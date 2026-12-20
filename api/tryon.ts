import { jsonHandler } from '../server/http.js';
import { runTryOn, type TryOnRequest } from '../server/tryon.js';

export const config = { maxDuration: 300 };
export default jsonHandler((input: TryOnRequest) => runTryOn(input));
