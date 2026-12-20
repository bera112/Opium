import { jsonHandler } from '../server/http.js';
import { runFinds, type FindsRequest } from '../server/finds.js';

export const config = { maxDuration: 300 };
export default jsonHandler((input: FindsRequest) => runFinds(input));
