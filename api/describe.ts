import { jsonHandler } from '../server/http';
import { describeGarment } from '../server/describe';

export const config = { maxDuration: 60 };
export default jsonHandler((input: { image: string }) => describeGarment(input));
