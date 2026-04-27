FROM node:alpine
RUN apk add --no-cache git python3 make g++ bash coreutils grep sed findutils tar curl

RUN npm install -g @google/gemini-cli

ENV GEMINI_CLI_TRUST_WORKSPACE=true
ENV ADOC_SKIP_UPDATE_CHECK=true
ENV NODE_ENV=production

WORKDIR /app
COPY server.js .

# Create empty directories to satisfy internal checks without scanning host files
RUN mkdir -p /root/.gemini/history /root/.gemini/tmp /root/.gemini/skills /root/.gemini/agents /root/.gemini/extensions /root/.gemini/mcp /tmp/empty

# Set permissions if needed (though root is default)
RUN chmod -R 777 /root/.gemini

EXPOSE 8080
CMD ["node", "server.js"]
