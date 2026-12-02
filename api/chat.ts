import { jsonHandler } from '../server/http';
import { runChat, type ChatRequest } from '../server/chat';

export const config = { maxDuration: 60 };
export default jsonHandler((input: ChatRequest) => runChat(input));
