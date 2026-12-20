import { jsonHandler } from '../server/http.js';
import { describeGarment } from '../server/describe.js';

export const config = { maxDuration: 60 };
export default jsonHandler((input: { image: string }) => describeGarment(input));
