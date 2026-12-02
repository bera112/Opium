import { jsonHandler } from '../server/http';
import { runFinds, type FindsRequest } from '../server/finds';

export const config = { maxDuration: 300 };
export default jsonHandler((input: FindsRequest) => runFinds(input));
