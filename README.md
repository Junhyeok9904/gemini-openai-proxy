# Gemini CLI OpenAI Wrapper

An OpenAI-compatible API wrapper for [@google/gemini-cli](https://www.npmjs.com/package/@google/gemini-cli). This project allows you to use Gemini CLI's powerful agent capabilities with existing apps and libraries that support the OpenAI API.

## Features

- **OpenAI Compatibility**: Supports `/v1/chat/completions` endpoint.
- **Real-time Streaming**: Full support for Server-Sent Events (SSE) streaming (`stream: true`).
- **Multi-user Sessions**: Isolated conversation history for different users using the `user` field in the request.
- **Agent Skill Integration**: Automatically mounts and enables Gemini CLI skills and extensions inside the container.
- **Performance Optimized**: 
    - IPv6 lookup delay removed (forced `127.0.0.1`).
    - Zero-scan overhead by using a dedicated empty working directory.
    - Lightweight `node:alpine` based Docker image.

## Directory Structure

- `server.js`: The Node.js wrapper server.
- `Dockerfile`: Minimal Docker configuration.
- `run.ps1`: PowerShell script for build, run, and test.
- `test-stream.js`: Script to verify real-time streaming.
- `test-multi-user.js`: Script to verify session isolation.

## Getting Started

### Prerequisites

- [Docker](https://www.docker.com/)
- [@google/gemini-cli](https://www.npmjs.com/package/@google/gemini-cli) installed and authenticated on your host.

### Running with Docker

1. Ensure your Gemini CLI is authenticated (check `~/.gemini/accesstoken.txt`).
2. Run the provided PowerShell script:

```powershell
./run.ps1
```

The server will be available at `http://localhost:8080`.

### API Usage Example

```bash
curl http://localhost:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gemini",
    "messages": [{"role": "user", "content": "Hello!"}],
    "user": "unique_user_id"
  }'
```

## Configuration

- **Port**: Defaults to `8080`.
- **Mounts**: The container mounts `~/.gemini` to access authentication and extensions.
- **Skills**: Project-specific skills in `./.gemini/skills` are also mounted if present.

## License

MIT
