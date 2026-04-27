const http = require('http');

async function sendRequest(user, message) {
    const data = JSON.stringify({
        model: 'gemini-3.1-flash-lite-preview',
        messages: [{ role: 'user', content: message }],
        user: user
    });

    const options = {
        hostname: '127.0.0.1',
        port: 8080,
        path: '/v1/chat/completions',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': data.length
        }
    };

    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve(JSON.parse(body)));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function runTest() {
    console.log('--- Multi-User Session Test ---');
    
    console.log('\n[User A] Step 1: Telling name...');
    await sendRequest('user_a', 'My name is Alice. Remember this.');
    
    console.log('[User B] Step 1: Telling name...');
    await sendRequest('user_b', 'My name is Bob. Remember this.');
    
    console.log('\n[User A] Step 2: Asking name...');
    const resA = await sendRequest('user_a', 'What is my name?');
    console.log('Response for User A:', resA.choices[0].message.content);
    
    console.log('[User B] Step 2: Asking name...');
    const resB = await sendRequest('user_b', 'What is my name?');
    console.log('Response for User B:', resB.choices[0].message.content);
}

runTest().catch(console.error);
