import { jsonHandler } from '../server/http';
import { runStylist, type StylistRequest } from '../server/stylist';

export const config = { maxDuration: 60 };
export default jsonHandler((input: StylistRequest) => runStylist(input));
