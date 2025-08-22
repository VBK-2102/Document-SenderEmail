import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import { MongoClient, ObjectId, GridFSBucket } from 'mongodb';
import QRCode from 'qrcode';
import nodemailer from 'nodemailer';
import { v4 as uuidv4 } from 'uuid';
import { Readable } from 'stream';
import { ethers } from 'ethers';

dotenv.config();

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cors({
  origin: '*',
  credentials: true,
}));

// ---------- Mongo Setup ----------
const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const dbName = process.env.DB_NAME || 'qr_doc2';
let db, bucket, client;
async function initMongo() {
  client = new MongoClient(mongoUri);
  await client.connect();
  db = client.db(dbName);
  bucket = new GridFSBucket(db, { bucketName: 'docs' });
  console.log('[MongoDB] Connected');
}
initMongo().catch(err => {
  console.error('Failed to connect to MongoDB:', err);
  process.exit(1);
});

// ---------- Email Setup ----------
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// ---------- Blockchain / ethers ----------
let provider, wallet, contract;
try {
  provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://127.0.0.1:8545');
  wallet = new ethers.Wallet(process.env.PRIVATE_KEY || '', provider);
  const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || '';
  const ABI = [
    "function storeDocument(bytes32 receiverHash, bytes32 docHash) external",
    "function verifyDocument(bytes32 docHash) external view returns (bool)",
    "function getDocument(bytes32 docHash) external view returns (address, bytes32, bytes32, uint256)"
  ];
  if (CONTRACT_ADDRESS) {
    contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);
    console.log('[Blockchain] Setup complete with contract at:', CONTRACT_ADDRESS);
  }
} catch (e) {
  console.warn('[Blockchain] Setup failed:', e.message);
  console.warn('[Blockchain] Continuing without blockchain support');
}

// Multer: in-memory
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// Helpers
const keccak256 = (buf) => ethers.keccak256(buf); // returns 0x-prefixed hex string

function uploadBufferToGridFS(filename, buffer, metadata = {}) {
  return new Promise((resolve, reject) => {
    const readable = Readable.from(buffer);
    const uploadStream = bucket.openUploadStream(filename, { metadata });
    readable.pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => resolve(uploadStream.id));
  });
}

async function generateSplitQRs(token) {
  const mid = Math.ceil(token.length / 2);
  const part1 = token.slice(0, mid);
  const part2 = token.slice(mid);
  const qr1 = await QRCode.toDataURL(part1);
  const qr2 = await QRCode.toDataURL(part2);
  return { part1, part2, qr1, qr2 };
}

// -------------------- ROUTES --------------------

// Sender: upload + email + on-chain store
app.post('/api/send', upload.single('file'), async (req, res) => {
  try {
    console.log('Received upload request:', { email: req.body?.toEmail, fileName: req.file?.originalname });
    const toEmail = (req.body?.toEmail || '').trim();
    if (!toEmail) return res.status(400).json({ success: false, error: 'toEmail is required' });
    if (!req.file) return res.status(400).json({ success: false, error: 'file is required' });

    const originalname = req.file.originalname;
    
    // Verify MongoDB connection
    if (!db) {
      throw new Error('Database connection not established');
    }
    
    // Save file
    console.log('Uploading file to GridFS...');
    const fileId = await uploadBufferToGridFS(originalname, req.file.buffer, { originalname });
    console.log('File uploaded to GridFS, id:', fileId);

    // Compute file hash (keccak256 over raw bytes)
    const docHashHex = keccak256(req.file.buffer);
    const receiverHashHex = keccak256(ethers.toUtf8Bytes(toEmail.toLowerCase()));

    // Store in DB mapping token -> file
    const token = uuidv4().replace(/-/g, '');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    
    console.log('Inserting document into links collection...');
    await db.collection('links').insertOne({
      token,
      fileId,
      originalname,
      createdAt: now,
      expiresAt,
      used: false,
      docHashHex,
      receiverHashHex
    });
    console.log('Document inserted into links collection');

    // Store hash on-chain if possible
    let blockchainStored = false;
    try {
      if (contract) {
        console.log('Storing document hash on blockchain...');
        const tx = await contract.storeDocument(receiverHashHex, docHashHex);
        await tx.wait();
        console.log('[Blockchain] Stored doc hash on-chain:', docHashHex);
        blockchainStored = true;
      } else {
        console.warn('[Blockchain] contract not configured; skipping on-chain store.');
      }
    } catch (error) {
      console.warn('[Blockchain] Failed to store on chain:', error.message);
      // Continue with the rest of the process even if blockchain storage fails
    }

    // Generate QR halves of token
    console.log('Generating QR codes...');
    const { qr1, qr2 } = await generateSplitQRs(token);
    console.log('QR codes generated');

    // Email them
    const combineUrl = (process.env.CLIENT_URL || 'http://localhost:5173') + '/combine';
    const html = `
      <div style="font-family:Arial, sans-serif">
        <h2>You've received a secure document</h2>
        <p>Open the Combiner page and scan BOTH QR codes to reconstruct the access token.</p>
        <p><a href="${combineUrl}" target="_blank">Open Combiner</a></p>
        <div style="display:flex; gap:24px; margin-top:16px;">
          <div><p>QR #1</p><img src="cid:qr1"/></div>
          <div><p>QR #2</p><img src="cid:qr2"/></div>
        </div>
        <p style="margin-top:16px; font-size:12px; color:#555">
          Tip: If scanning fails, you can paste the codes manually on the Combiner page.
        </p>
      </div>
    `;

    console.log('Sending email...');
    const mail = await transporter.sendMail({
      from: process.env.SENDER_EMAIL || process.env.SMTP_USER,
      to: toEmail,
      subject: 'Secure Document QRs',
      html,
      attachments: [
        { filename: 'qr1.png', content: qr1.split(',')[1], encoding: 'base64', cid: 'qr1' },
        { filename: 'qr2.png', content: qr2.split(',')[1], encoding: 'base64', cid: 'qr2' },
      ]
    });
    console.log('Email sent successfully');

    res.json({
      success: true,
      message: `File uploaded and QR codes emailed${blockchainStored ? '. Document hash stored on blockchain' : ' (blockchain storage skipped)'}`,
      fileId,
      emailId: mail.messageId,
      docHashHex,
      receiverHashHex,
      blockchainStored
    });
  } catch (err) {
    console.error('Error in /api/send:', err.message);
    console.error('Error stack:', err.stack);
    res.status(500).json({ 
      success: false, 
      error: process.env.NODE_ENV === 'development' ? err.message : 'Internal error',
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
});

// Resolve token -> download URL + metadata
app.get('/api/resolve', async (req, res) => {
  try {
    const token = req.query.token;
    if (!token) return res.status(400).json({ success: false, error: 'token is required' });

    const record = await db.collection('links').findOne({ token });
    if (!record) return res.status(404).json({ success: false, error: 'Invalid token' });
    if (new Date(record.expiresAt) < new Date()) {
      return res.status(410).json({ success: false, error: 'Token expired' });
    }

    const baseUrl = process.env.API_URL || 'http://localhost:5000';
    const downloadUrl = `${baseUrl}/api/download/${record.fileId.toString()}?token=${encodeURIComponent(token)}`;
    res.json({
      success: true,
      fileId: record.fileId.toString(),
      filename: record.originalname,
      downloadUrl,
      onChainDocHash: record.docHashHex
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

// Verify authenticity via blockchain (server-side)
app.get('/api/verify', async (req, res) => {
  try {
    const token = req.query.token;
    if (!token) return res.status(400).json({ success: false, error: 'token is required' });

    const record = await db.collection('links').findOne({ token });
    if (!record) return res.status(404).json({ success: false, error: 'Invalid token' });
    if (!contract) return res.status(500).json({ success: false, error: 'Contract not configured' });

    const isValid = await contract.verifyDocument(record.docHashHex);
    res.json({ success: true, isValid, docHashHex: record.docHashHex });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

// Download stream (requires token)
app.get('/api/download/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const token = req.query.token;
    if (!ObjectId.isValid(id)) return res.status(400).json({ success: false, error: 'Invalid id' });
    if (!token) return res.status(400).json({ success: false, error: 'token is required' });

    const record = await db.collection('links').findOne({ token });
    if (!record) return res.status(404).json({ success: false, error: 'Invalid token' });
    if (record.fileId.toString() !== id) {
      return res.status(403).json({ success: false, error: 'Token-file mismatch' });
    }
    if (new Date(record.expiresAt) < new Date()) {
      return res.status(410).json({ success: false, error: 'Token expired' });
    }

    const filesCol = db.collection('docs.files');
    const fileDoc = await filesCol.findOne({ _id: new ObjectId(id) });
    if (!fileDoc) return res.status(404).json({ success: false, error: 'File not found' });

    res.setHeader('Content-Type', fileDoc.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileDoc.filename || 'file')}"`);

    const downloadStream = bucket.openDownloadStream(new ObjectId(id));
    downloadStream.on('error', (err) => {
      console.error('Stream error:', err);
      res.status(500).end();
    });
    downloadStream.pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

const port = parseInt(process.env.PORT || '5000', 10);
app.listen(port, () => console.log('Server listening on', port));
