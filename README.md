Prereqs

Node.js 18+, npm

MongoDB running locally (mongod)

Hardhat (we use local Hardhat node for testing blockchain)

An SMTP account for email (Gmail app password recommended)

Contracts

cd contracts
npm install
# Run local chain:
npx hardhat node  #continuously
# in another terminal:
npx hardhat compile
npx hardhat run scripts/deploy.js --network localhost
# Copy the printed contract address
docnn2\contracts"; npx hardhat run scripts/deploy.js --network localhost; npx hardhat run scripts/store-doc.js --network localhost

Server

cd server
cp .env.example .env
# edit server/.env:
# - set MONGODB_URI, DB_NAME, CLIENT_URL
# - SMTP_* values
# - RPC_URL=http://127.0.0.1:8545
# - PRIVATE_KEY = one of the accounts printed by hardhat node
# - CONTRACT_ADDRESS = contract address from deploy
npm install
npm run dev
# verify: http://localhost:5000/api/health

 Set-Location -Path "C:\Users\Admin\Desktop\Blockchain22\docnn2\server"; node src/index.js

Client

cd client
cp .env.example .env
npm install
npm run dev
# open http://localhost:5173

Troubleshooting common issues

File download failing — make sure links collection contains token mapped to the fileId and that docs.files has the file; check server logs.

Email not sent — verify SMTP credentials and allow less-secure apps or use an app password for Gmail.

Contract calls failing — ensure RPC_URL (Hardhat node) and PRIVATE_KEY are set; ensure CONTRACT_ADDRESS is correct.

CORS — ensure CLIENT_URL matches the frontend origin.
