require('dotenv').config()

const express = require('express')
const fs = require('fs')
const path = require('path')

const app = express()
const PORT = process.env.PORT ?? 3000
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_URL
const LOGS_DIR = path.join(__dirname, 'logs')
const COUNTER_FILE = path.join(LOGS_DIR, 'counter.txt')

if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true })

let requestCounter = 0
if (fs.existsSync(COUNTER_FILE)) {
    const savedCounter = fs.readFileSync(COUNTER_FILE, 'utf8').trim()
    requestCounter = parseInt(savedCounter) ?? 0
}

function hexdump(data) {
    const bytes = Buffer.from(data)
    let result = ''
    for (let i = 0; i < bytes.length; i += 16) {
        const offset = i.toString(16).padStart(8, '0')
        const chunk = bytes.slice(i, i + 16)
        const hex = Array.from(chunk)
            .map((b) => b.toString(16).padStart(2, '0'))
            .join(' ')
        const ascii = Array.from(chunk)
            .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
            .join('')
        result += `${offset}  ${hex.padEnd(48, ' ')}  ${ascii}\n`
    }
    return result
}

async function sendToDiscord(message) {
    if (!DISCORD_WEBHOOK) return
    try {
        const fetch = (await import('node-fetch')).default
        await fetch(DISCORD_WEBHOOK, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                content: `\`\`\`\n${message.substring(0, 1900)}\n\`\`\``,
            }),
        })
    } catch (err) {
        console.error('Discord webhook error:', err)
    }
}

app.get('/api/logs', (req, res) => {
    if ((req.query.head ? 1 : 0) + (req.query.tail ? 1 : 0) > 1) {
        return res.status(400).json({ error: 'Specify only one of head or tail.' })
    }

    try {
        const files = fs
            .readdirSync(LOGS_DIR)
            .filter((f) => f.endsWith('.json'))
            .map((f) => ({
                name: f,
                time: fs.statSync(path.join(LOGS_DIR, f)).mtime.getTime(),
            }))
            .sort((a, b) => a.time - b.time)

        if (files.length === 0) {
            return res.json({ logs: [] })
        }

        let selectedFiles = files
        let mode = 'all'

        if (req.query.head) {
            selectedFiles = files.slice(0, parseInt(req.query.head) ?? 10)
            mode = 'head'
        } else if (req.query.tail) {
            selectedFiles = files.slice(-(parseInt(req.query.tail) ?? 10))
            mode = 'tail'
        }

        const logs = selectedFiles.map((f) => {
            const content = fs.readFileSync(path.join(LOGS_DIR, f.name), 'utf8')
            return JSON.parse(content)
        })

        if (req.query.pretty !== undefined) {
            const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Attack Hook Logs</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Monaco', 'Menlo', monospace; background: #fff; color: #000; padding: 20px; }
        .container { max-width: 1400px; margin: 0 auto; }
        h1 { margin-bottom: 20px; font-size: 24px; }
        .stats { background: #f5f5f5; padding: 15px; margin-bottom: 20px; border: 1px solid #ddd; }
        .stats span { font-weight: bold; }
        .log-entry { background: #fff; margin-bottom: 15px; border: 1px solid #ddd; overflow: hidden; }
        .log-header { background: #f5f5f5; padding: 12px 15px; border-bottom: 1px solid #ddd; display: flex; justify-content: space-between; align-items: center; }
        .log-number { font-weight: bold; font-size: 16px; }
        .log-method { padding: 4px 8px; font-size: 12px; font-weight: bold; margin: 0 10px; }
        .log-url { flex: 1; }
        .log-time { font-size: 12px; color: #666; }
        .log-body { padding: 15px; }
        .log-section { margin-bottom: 15px; }
        .log-section-title { font-weight: bold; margin-bottom: 8px; font-size: 13px; }
        .log-content { background: #f9f9f9; padding: 10px; border: 1px solid #ddd; white-space: pre-wrap; word-break: break-all; font-size: 12px; line-height: 1.5; }
        .empty { color: #999; font-style: italic; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Attack Hook Logs</h1>
        <div class="stats">
            <span>Mode:</span> ${mode} | <span>Count:</span> ${logs.length} | <span>Total:</span> ${requestCounter}
        </div>
        ${logs
            .map(
                (log) => `
        <div class="log-entry">
            <div class="log-header">
                <div style="display: flex; align-items: center;">
                    <span class="log-number">#${log.requestNumber}</span>
                    <span class="log-method">${log.method}</span>
                    <span class="log-url">${log.url}</span>
                </div>
                <span class="log-time">${log.timestamp}</span>
            </div>
            <div class="log-body">
                <div class="log-section">
                    <div class="log-section-title">Connection</div>
                    <div class="log-content">IP: ${log.remoteAddress} | Protocol: ${log.protocol} | HTTP/${
                    log.httpVersion
                }</div>
                </div>
                <div class="log-section">
                    <div class="log-section-title">Headers</div>
                    <div class="log-content">${JSON.stringify(log.headers, null, 2)}</div>
                </div>
                ${
                    Object.keys(log.queryParameters).length > 0
                        ? `
                <div class="log-section">
                    <div class="log-section-title">Query Parameters</div>
                    <div class="log-content">${JSON.stringify(log.queryParameters, null, 2)}</div>
                </div>
                `
                        : ''
                }
                <div class="log-section">
                    <div class="log-section-title">Body</div>
                    <div class="log-content">${log.body ? log.body : '<span class="empty">(empty)</span>'}</div>
                </div>
                ${
                    log.bodyHexdump
                        ? `
                <div class="log-section">
                    <div class="log-section-title">Hexdump</div>
                    <div class="log-content">${log.bodyHexdump}</div>
                </div>
                `
                        : ''
                }
            </div>
        </div>
        `
            )
            .join('')}
    </div>
</body>
</html>
            `
            res.send(html)
        } else {
            res.json({ logs, mode, count: logs.length })
        }
    } catch (err) {
        res.status(500).json({ error: err.message })
    }
})

app.use((req, res, next) => {
    requestCounter++
    const timestamp = new Date().toISOString()
    const reqNum = requestCounter

    const chunks = []

    req.on('data', (chunk) => {
        chunks.push(chunk)
    })

    req.on('end', async () => {
        const buffer = Buffer.concat(chunks)
        const bodyData = buffer.toString('utf8')

        const logData = {
            requestNumber: reqNum,
            timestamp: timestamp,
            method: req.method,
            url: req.url,
            protocol: req.protocol,
            httpVersion: req.httpVersion,
            remoteAddress: req.ip,
            headers: req.headers,
            queryParameters: req.query,
            body: bodyData,
            bodyHexdump: bodyData ? hexdump(bodyData) : '',
        }

        const logEntry = [
            `===== Request #${reqNum} =====`,
            `-- Timestamp: ${timestamp}`,
            `-- Method: ${req.method}`,
            `-- URL: ${req.url}`,
            `-- Protocol: ${req.protocol}`,
            `-- HTTP Version: ${req.httpVersion}`,
            `-- Remote Address: ${req.ip}`,
            `-- Headers:`,
            JSON.stringify(req.headers, null, 2),
            `-- Query Parameters:`,
            JSON.stringify(req.query, null, 2),
            `-- Body (Raw):`,
            bodyData ?? '(empty)',
            `-- Body (Hexdump):`,
            bodyData ? hexdump(bodyData) : '(empty)',
        ].join('\n')

        const baseFilename = `${reqNum.toString().padStart(6, '0')}_${timestamp.replace(/[:.]/g, '-')}`
        const logPath = path.join(LOGS_DIR, `${baseFilename}.log`)
        const jsonPath = path.join(LOGS_DIR, `${baseFilename}.json`)

        fs.writeFileSync(logPath, logEntry)
        fs.writeFileSync(jsonPath, JSON.stringify(logData, null, 2))
        fs.writeFileSync(COUNTER_FILE, reqNum.toString())

        const discordMessage = [
            `===== Request #${reqNum} =====`,
            `-- Time: ${timestamp}`,
            `-- ${req.method} ${req.url}`,
            `-- IP: ${req.ip}`,
            `-- Headers: ${JSON.stringify(req.headers)}`,
            `-- Query: ${JSON.stringify(req.query)}`,
            `-- Body: ${bodyData.substring(0, 500)}${bodyData.length > 500 ? '...' : ''}`,
        ].join('\n')

        await sendToDiscord(discordMessage)

        res.status(200).send('OK')
    })
})

app.listen(PORT, () => {
    console.log(`Webhook server running on port ${PORT}`)
})
