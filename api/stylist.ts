import { jsonHandler } from '../server/http.js';
import { runStylist, type StylistRequest } from '../server/stylist.js';

export const config = { maxDuration: 60 };
export default jsonHandler((input: StylistRequest) => runStylist(input));
