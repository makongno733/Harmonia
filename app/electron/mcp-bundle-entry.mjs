// Standalone bundled MCP Server entrypoint for packaged Harmonia apps.
// esbuild bundles this together with src/{model,agent-api,ai-skills}.mjs into a
// single self-contained Node.js script placed outside app.asar in Resources/.
import * as model from '../src/model.mjs';
import * as agent from '../src/agent-api.mjs';
import * as skills from '../src/ai-skills.mjs';
import mcpServer from './mcp-server.cjs';

mcpServer.startMcpServer(async () => ({ model, agent, skills }));
