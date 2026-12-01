import { jsonHandler } from '../server/http';
import { runTryOn, type TryOnRequest } from '../server/tryon';

export const config = { maxDuration: 300 };
export default jsonHandler((input: TryOnRequest) => runTryOn(input));
