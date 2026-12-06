// Shared config loading for the CLI programs.
// One JSON file holds everything; see config.example.json.

import { readFileSync } from 'node:fs';
import { hexToBytes } from '@noble/hashes/utils.js';
import { getPublicKey } from 'nostr-tools/pure';
import { decode } from 'nostr-tools/nip19';
import { normalizeRelayUrl } from './report.js';

export function loadConfig(path) {
  const cfg = JSON.parse(readFileSync(path, 'utf8'));
  if (!cfg.relayUrl) throw new Error('config: relayUrl is required');
  cfg.relayUrl = normalizeRelayUrl(cfg.relayUrl);
  cfg.frequency ??= 300;
  cfg.publishTo = (cfg.publishTo ?? [cfg.relayUrl]).map(normalizeRelayUrl);
  cfg.readFrom = (cfg.readFrom ?? cfg.publishTo).map(normalizeRelayUrl);
  cfg.clusters ??= [];
  for (const c of cfg.clusters) c.peers = (c.peers ?? []).map(normalizeRelayUrl);
  return cfg;
}

/** Read the relay's `self` secret key: hex or nsec, from a file or env. */
export function loadSecretKey(cfg) {
  let raw = process.env.RD_SECRET_KEY;
  if (!raw && cfg.secretKeyFile) raw = readFileSync(cfg.secretKeyFile, 'utf8');
  if (!raw) throw new Error('no secret key: set RD_SECRET_KEY or secretKeyFile');
  raw = raw.trim();
  const sk = raw.startsWith('nsec') ? decode(raw).data : hexToBytes(raw);
  return { sk, pk: getPublicKey(sk) };
}

export function log(...a) {
  console.log(new Date().toISOString(), ...a);
}
