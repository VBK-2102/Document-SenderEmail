import React, { useState, useCallback } from 'react'
import { API_BASE_URL } from './config'
import { Button, Card, Input, FileInput } from './components'

export default function Sender() {
  const [file, setFile] = useState(null)
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState(null)

  const onSubmit = async (e) => {
    e.preventDefault()
    setMessage('')
    setResult(null)
    if (!file) { setMessage('Pick a file first'); return }
    if (!email) { setMessage('Provide receiver email'); return }
    try {
      setLoading(true)
      const fd = new FormData()
      fd.append('file', file)
      fd.append('toEmail', email)

      const resp = await fetch(`${API_BASE_URL}/api/send`, { 
        method: 'POST', 
        body: fd,
        // Do not set Content-Type header, let the browser set it with the boundary
      })
      const data = await resp.json()
      if (!data.success) throw new Error(data.error || 'Failed')
      console.log('Upload response:', data)
      setResult(data)
      setMessage('Email sent! QR codes delivered. Blockchain recorded hash (if configured).')
    } catch (err) {
      console.error('Upload error:', err)
      setMessage(err.message)
      if (err.response) {
        const text = await err.response.text()
        console.error('Server error details:', text)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ 
          color: '#2c3e50',
          marginBottom: '12px'
        }}>Send Secure Documents</h2>
        <p style={{ 
          color: '#6c757d',
          lineHeight: '1.5'
        }}>
          Upload a document and send two QR codes to the receiver's email. 
          The document hash is recorded on-chain for integrity verification.
        </p>
      </div>

      <Card>
        <form onSubmit={onSubmit} style={{display:'grid', gap:20}}>
          <div>
            <label style={{
              display: 'block',
              marginBottom: '8px',
              color: '#495057',
              fontWeight: '500'
            }}>
              Document
            </label>
            <FileInput onChange={e => setFile(e.target.files?.[0])} />
            {file && (
              <div style={{
                marginTop: '8px',
                padding: '8px',
                backgroundColor: '#e8f4ff',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <span role="img" aria-label="file">📄</span>
                <span style={{color: '#0056b3'}}>{file.name}</span>
                <Button 
                  style={{marginLeft: 'auto', padding: '4px 8px'}}
                  onClick={() => setFile(null)}
                >
                  ✕
                </Button>
              </div>
            )}
          </div>

          <div>
            <label style={{
              display: 'block',
              marginBottom: '8px',
              color: '#495057',
              fontWeight: '500'
            }}>
              Receiver's Email
            </label>
            <Input
              type="email"
              placeholder="Enter receiver's email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            primary
            disabled={loading || !file || !email}
            style={{marginTop: '8px'}}
          >
            {loading ? (
              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'}}>
                <span>Sending...</span>
                <div style={{
                  width: '16px',
                  height: '16px',
                  border: '2px solid #ffffff',
                  borderTop: '2px solid transparent',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                }}></div>
              </div>
            ) : (
              <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                <span role="img" aria-label="send">📤</span>
                <span>Upload & Send</span>
              </div>
            )}
          </Button>
        </form>
      </Card>

      {message && (
        <div style={{
          marginTop: '16px',
          padding: '12px',
          borderRadius: '6px',
          backgroundColor: message.includes('sent') ? '#d4edda' : '#f8d7da',
          color: message.includes('sent') ? '#155724' : '#721c24',
          border: `1px solid ${message.includes('sent') ? '#c3e6cb' : '#f5c6cb'}`,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <span role="img" aria-label={message.includes('sent') ? 'success' : 'error'}>
            {message.includes('sent') ? '✅' : '⚠️'}
          </span>
          {message}
        </div>
      )}

      {result && (
        <Card style={{marginTop: '16px'}}>
          <h3 style={{margin: '0 0 16px 0', color: '#2c3e50'}}>Transaction Details</h3>
          <div style={{
            display: 'grid',
            gap: '12px',
            fontSize: '14px',
            color: '#495057'
          }}>
            <div style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center'
            }}>
              <strong>File ID:</strong>
              <code style={{
                backgroundColor: '#f8f9fa',
                padding: '2px 6px',
                borderRadius: '4px'
              }}>{result.fileId}</code>
            </div>
            <div style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center'
            }}>
              <strong>Email ID:</strong>
              <code style={{
                backgroundColor: '#f8f9fa',
                padding: '2px 6px',
                borderRadius: '4px'
              }}>{result.emailId}</code>
            </div>
            <div style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center'
            }}>
              <strong>Document Hash:</strong>
              <code style={{
                backgroundColor: '#f8f9fa',
                padding: '2px 6px',
                borderRadius: '4px',
                wordBreak: 'break-all'
              }}>{result.docHashHex}</code>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
