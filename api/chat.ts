import { jsonHandler } from '../server/http.js';
import { runChat, type ChatRequest } from '../server/chat.js';

export const config = { maxDuration: 60 };
export default jsonHandler((input: ChatRequest) => runChat(input));
