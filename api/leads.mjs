// Vercel function: https://agentic-whale.vercel.app/api/leads
// Logic in gateway/handle.mjs (tested in test/gateway.test.mjs).
import { handle, status } from "../gateway/handle.mjs";

export function POST(request) { return handle(request); }
export function GET() { return status(); }
