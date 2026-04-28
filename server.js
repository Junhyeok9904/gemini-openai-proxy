const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const EMPTY_DIR = '/tmp/empty';
const HISTORY_BASE_DIR = '/root/.gemini/history';

// Pre-create base directories to ensure they exist
[EMPTY_DIR, HISTORY_BASE_DIR].forEach(dir => {
    try {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    } catch (err) {
        console.error(`Failed to create directory ${dir}: ${err.message}`);
    }
});

const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
        const reqStart = Date.now();
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            const parsingStart = Date.now();
            try {
                const data = JSON.parse(body);
                if (!data.messages || data.messages.length === 0) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({ error: 'Missing messages' }));
                }
                
                const lastMessage = data.messages[data.messages.length - 1].content;
                const stream = data.stream === true;
                
                // Multi-user session support: use 'user' field or default
                const sessionId = data.user || 'default';
                const sanitizedSessionId = sessionId.replace(/[^a-z0-9_-]/gi, '_');
                const sessionHistoryPath = path.posix.join(HISTORY_BASE_DIR, sanitizedSessionId);

                // Ensure session history path exists
                try {
                    if (!fs.existsSync(sessionHistoryPath)) {
                        fs.mkdirSync(sessionHistoryPath, { recursive: true });
                    }
                } catch (err) {
                    console.error(`Failed to create session history dir: ${err.message}`);
                }

                const parsingEnd = Date.now();
                
                console.log(`[STEP] JSON Parsing: ${parsingEnd - parsingStart}ms | Session: ${sanitizedSessionId} | Stream: ${stream}`);

                const args = [
                    '-p', lastMessage,
                    '-o', stream ? 'stream-json' : 'text',
                    '--yolo',
                    '--skip-trust'
                ];
                
                console.log(`[EXEC] gemini ${args.join(' ')}`);

                const child = spawn('gemini', args, {
                    env: { 
                        ...process.env, 
                        NO_COLOR: '1',
                        GEMINI_CLI_CONFIG_DIR: '/root/.gemini',
                        TERM: 'xterm-256color'
                    }
                });

                child.on('spawn', () => {
                    console.log(`[SPAWN] Process started with PID ${child.pid}`);
                });

                child.on('error', (err) => {
                    console.error(`[Spawn Error] Failed to start Gemini: ${err.message}`);
                    console.error(err);
                    if (stream) {
                        res.write(`data: ${JSON.stringify({ error: 'Failed to start Gemini', message: err.message })}\n\n`);
                        res.write('data: [DONE]\n\n');
                        res.end();
                    } else if (!res.headersSent) {
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'Failed to start Gemini', message: err.message }));
                    }
                });

                if (stream) {
                    res.writeHead(200, {
                        'Content-Type': 'text/event-stream',
                        'Cache-Control': 'no-cache',
                        'Connection': 'keep-alive'
                    });

                    let buffer = '';
                    child.stdout.on('data', (chunk) => {
                        buffer += chunk.toString();
                        let lines = buffer.split('\n');
                        buffer = lines.pop();

                        for (let line of lines) {
                            if (!line.trim()) continue;
                            try {
                                const json = JSON.parse(line);
                                // Parse gemini stream-json format
                                if (json.type === 'message' && json.delta === true) {
                                    const sseChunk = {
                                        id: `chatcmpl-${Date.now()}`,
                                        object: 'chat.completion.chunk',
                                        created: Math.floor(Date.now() / 1000),
                                        model: 'gemini-3.1-flash-lite-preview',
                                        choices: [{
                                            index: 0,
                                            delta: { content: json.content },
                                            finish_reason: null
                                        }]
                                    };
                                    res.write(`data: ${JSON.stringify(sseChunk)}\n\n`);
                                }
                            } catch (e) {
                                // Ignore non-json lines or errors
                            }
                        }
                    });

                    child.stderr.on('data', (data) => {
                        console.error(`[Gemini Stderr] ${data.toString()}`);
                    });

                    child.on('close', (code, signal) => {
                        if (code !== 0) {
                            console.error(`Gemini process exited with code ${code} and signal ${signal}`);
                        }
                        
                        // Send final chunk with finish_reason
                        const finalChunk = {
                            id: `chatcmpl-${Date.now()}`,
                            object: 'chat.completion.chunk',
                            created: Math.floor(Date.now() / 1000),
                            model: 'gemini-3.1-flash-lite-preview',
                            choices: [{
                                index: 0,
                                delta: {},
                                finish_reason: 'stop'
                            }]
                        };
                        res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
                        res.write('data: [DONE]\n\n');
                        res.end();
                        
                        const reqEnd = Date.now();
                        console.log(`[TIMING] Stream Closed | Total: ${((reqEnd - reqStart)/1000).toFixed(2)}s | Code: ${code}`);
                    });

                    // Handle client disconnect or response end
                    res.on('close', () => {
                        if (!child.killed) {
                            child.kill();
                        }
                    });

                } else {
                    let output = '';
                    let stderr = '';
                    child.stdout.on('data', (chunk) => { output += chunk; });
                    child.stderr.on('data', (chunk) => { stderr += chunk; });

                    child.on('close', (code) => {
                        const cmdEnd = Date.now();
                        
                        if (code !== 0) {
                            console.error(`Gemini process exited with code ${code}`);
                            res.writeHead(500, { 'Content-Type': 'application/json' });
                            return res.end(JSON.stringify({ 
                                error: 'Gemini CLI Execution Error',
                                code,
                                stderr: stderr.trim(),
                                stdout: output.trim()
                            }));
                        }

                        const response = {
                            id: `chatcmpl-${Date.now()}`,
                            choices: [{
                                index: 0,
                                message: { role: 'assistant', content: output.trim() },
                                finish_reason: 'stop'
                            }]
                        };

                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify(response));
                        
                        const reqEnd = Date.now();
                        console.log(`[TIMING] Gemini CLI: ${((cmdEnd - cmdStart)/1000).toFixed(2)}s | Total Internal: ${((reqEnd - reqStart)/1000).toFixed(2)}s`);
                    });
                }
            } catch (err) {
                console.error(`[Critical Error] ${err.message}`);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Internal Server Error', message: err.message }));
            }
        });
    } else {
        res.writeHead(404);
        res.end();
    }
});

server.listen(PORT, () => {
    console.log(`Ultra-Fast Wrapper with Streaming Support listening on port 8080`);
    
    // Check discovered skills
    const checkSkills = spawn('/usr/local/bin/gemini', ['skills', 'list'], {
        env: { ...process.env, GEMINI_CLI_CONFIG_DIR: '/root/.gemini' }
    });
    let skillList = '';
    checkSkills.stdout.on('data', (data) => { skillList += data; });
    checkSkills.on('close', () => {
        console.log('--- Discovered Skills ---');
        console.log(skillList.trim() || 'No skills found');
        console.log('-------------------------');
    });
});
