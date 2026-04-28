const http = require('http');

const data = JSON.stringify({
    model: 'diag',
    messages: [{ role: 'user', content: 'Tell me a short story about a fast robot in 3 sentences.' }],
    stream: true
});

const options = {
    hostname: '127.0.0.1',
    port: 8081,
    path: '/v1/chat/completions',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

console.log('--- Starting Real-time Stream Test ---');
const reqStart = Date.now();

const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    res.setEncoding('utf8');
    
    res.on('data', (chunk) => {
        // SSE format standard: data: {...}\n\n
        const lines = chunk.split('\n');
        for (let line of lines) {
            if (line.startsWith('data: ') && line !== 'data: [DONE]') {
                try {
                    const json = JSON.parse(line.substring(6));
                    if (json.choices[0].delta.content) {
                        process.stdout.write(json.choices[0].delta.content);
                    }
                } catch (e) {
                    // console.log('Non-JSON chunk:', line);
                }
            }
        }
    });
    
    res.on('end', () => {
        const reqEnd = Date.now();
        console.log(`\n\n--- Stream Test Finished in ${((reqEnd - reqStart)/1000).toFixed(2)}s ---`);
    });
});

req.on('error', (e) => {
    console.error(`problem with request: ${e.message}`);
});

req.write(data);
req.end();
