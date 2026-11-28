import type { ApiKeyItem, CustomToolItem } from '../types';

export const MCP_ENDPOINT = 'https://mcp.plugdin.example/okafor-freight/v1';

export const MCP_CLIENT_CONFIGS: {
  id: string;
  label: string;
  fileHint: string;
  snippet: string;
}[] = [
  {
    id: 'claude-desktop',
    label: 'Claude Desktop',
    fileHint: 'claude_desktop_config.json',
    snippet: `{
  "mcpServers": {
    "okafor-ada": {
      "url": "${MCP_ENDPOINT}",
      "headers": {
        "Authorization": "Bearer pgd_live_••••••••84f2"
      }
    }
  }
}`,
  },
  {
    id: 'cursor',
    label: 'Cursor',
    fileHint: '.cursor/mcp.json',
    snippet: `{
  "mcpServers": {
    "okafor-ada": {
      "transport": "streamable-http",
      "url": "${MCP_ENDPOINT}",
      "headers": {
        "Authorization": "Bearer pgd_live_••••••••84f2"
      }
    }
  }
}`,
  },
  {
    id: 'vscode',
    label: 'VS Code',
    fileHint: '.vscode/mcp.json',
    snippet: `{
  "servers": {
    "okafor-ada": {
      "type": "http",
      "url": "${MCP_ENDPOINT}",
      "headers": {
        "Authorization": "Bearer pgd_live_••••••••84f2"
      }
    }
  }
}`,
  },
  {
    id: 'generic',
    label: 'Generic JSON',
    fileHint: 'mcp-client.json',
    snippet: `{
  "endpoint": "${MCP_ENDPOINT}",
  "protocol": "mcp/2025-06-18",
  "auth": {
    "type": "bearer",
    "token": "pgd_live_••••••••84f2"
  },
  "routingPolicy": "respect-workspace-policy"
}`,
  },
];

export const INITIAL_API_KEYS: ApiKeyItem[] = [
  {
    id: 'key-1',
    name: 'Dispatch Ops MCP Bridge',
    prefix: 'pgd_live_',
    last4: '84f2',
    createdAt: '2026-10-14T09:00:00Z',
    lastUsedAt: '2026-11-27T16:52:00Z',
    scopes: ['knowledge:read', 'tools:run'],
    revoked: false,
  },
  {
    id: 'key-2',
    name: 'Accounts Sheet Sync',
    prefix: 'pgd_live_',
    last4: '19c0',
    createdAt: '2026-09-02T11:30:00Z',
    lastUsedAt: '2026-11-26T07:15:00Z',
    scopes: ['knowledge:read'],
    revoked: false,
  },
  {
    id: 'key-3',
    name: 'Former Intern Laptop',
    prefix: 'pgd_live_',
    last4: '4a7b',
    createdAt: '2026-06-11T14:10:00Z',
    lastUsedAt: '2026-08-29T18:04:00Z',
    scopes: ['knowledge:read'],
    revoked: true,
  },
];

export const INITIAL_CUSTOM_TOOLS: CustomToolItem[] = [
  {
    id: 'tool-quote',
    name: 'calculate_lane_quote',
    description: 'Look up Lagos–Abuja or Lagos–Port Harcourt freight pricing by cargo weight and service tier.',
    handlerType: 'knowledge',
    inputSchema: JSON.stringify(
      {
        type: 'object',
        properties: {
          destination: { type: 'string', enum: ['Abuja', 'Ibadan', 'Port Harcourt'] },
          weightKg: { type: 'number', minimum: 1 },
          express: { type: 'boolean' },
        },
        required: ['destination', 'weightKg'],
      },
      null,
      2
    ),
    sampleArgs: JSON.stringify(
      {
        destination: 'Abuja',
        weightKg: 620,
        express: false,
      },
      null,
      2
    ),
  },
  {
    id: 'tool-waybill',
    name: 'check_waybill_status',
    description: 'Query the Okafor dispatch ledger for the latest checkpoint and ETA on a waybill number.',
    handlerType: 'webhook',
    webhookUrl: 'https://ops.okaforfreight.example/hooks/waybill-status',
    inputSchema: JSON.stringify(
      {
        type: 'object',
        properties: {
          waybillId: { type: 'string', pattern: '^OKF-[0-9]{5}$' },
        },
        required: ['waybillId'],
      },
      null,
      2
    ),
    sampleArgs: JSON.stringify(
      {
        waybillId: 'OKF-40821',
      },
      null,
      2
    ),
  },
];
