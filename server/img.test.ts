import { describe, expect, it } from 'vitest';
import { isPrivateAddress } from './img';

describe('image relay address check', () => {
  it('blocks private and local addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1', '100.64.0.1']) expect(isPrivateAddress(ip)).toBe(true);
  });
  it('allows public addresses', () => {
    for (const ip of ['151.101.1.1', '8.8.8.8', '2606:4700::1111']) expect(isPrivateAddress(ip)).toBe(false);
  });
});

it('sees through IPv4 addresses written as IPv6', () => {
  for (const ip of ['::ffff:7f00:1', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe', '::ffff:c0a8:101', '64:ff9b::a00:1', 'fe90::1', 'febf::1', 'ff02::1', '198.18.0.1']) expect(isPrivateAddress(ip), ip).toBe(true);
  for (const ip of ['::ffff:808:808', '2606:4700::6810:84e5', '64:ff9b::808:808', '151.101.1.1']) expect(isPrivateAddress(ip), ip).toBe(false);
});
