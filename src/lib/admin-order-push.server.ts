import { createECDH, createHmac, createPrivateKey, createSign, createCipheriv, hkdfSync, randomBytes } from "node:crypto";
import { getExternalSupabaseAdmin } from "@/integrations/supabase/external-admin.server";

type PushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

function decodeBase64Url(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

function encodeBase64Url(value: Buffer): string {
  return value.toString("base64url");
}

function hkdfExpand(pseudorandomKey: Buffer, info: Buffer, length: number): Buffer {
  const blocks: Buffer[] = [];
  let previous = Buffer.alloc(0);
  let outputLength = 0;
  for (let counter = 1; outputLength < length; counter += 1) {
    previous = createHmac("sha256", pseudorandomKey)
      .update(Buffer.concat([previous, info, Buffer.from([counter])]))
      .digest();
    blocks.push(previous);
    outputLength += previous.length;
  }
  return Buffer.concat(blocks).subarray(0, length);
}
function getVapidKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@houseofflags.tn";
  if (!publicKey || !privateKey) return null;

  const rawPublicKey = decodeBase64Url(publicKey);
  const rawPrivateKey = decodeBase64Url(privateKey);
  if (rawPublicKey.length !== 65 || rawPrivateKey.length !== 32) {
    console.error("Order push is disabled: VAPID keys have an invalid format.");
    return null;
  }
  return { publicKey, rawPublicKey, rawPrivateKey, subject };
}

function createVapidAuthorization(endpoint: string, keys: NonNullable<ReturnType<typeof getVapidKeys>>) {
  const audience = new URL(endpoint).origin;
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = encodeBase64Url(Buffer.from(JSON.stringify({ aud: audience, exp: now + 12 * 60 * 60, sub: keys.subject })));
  const input = `${header}.${body}`;
  const x = encodeBase64Url(keys.rawPublicKey.subarray(1, 33));
  const y = encodeBase64Url(keys.rawPublicKey.subarray(33, 65));
  const privateKey = createPrivateKey({ key: { kty: "EC", crv: "P-256", x, y, d: encodeBase64Url(keys.rawPrivateKey) }, format: "jwk" });
  const signer = createSign("SHA256");
  signer.update(input);
  signer.end();
  const signature = signer.sign({ key: privateKey, dsaEncoding: "ieee-p1363" });
  return `vapid t=${input}.${encodeBase64Url(signature)}, k=${keys.publicKey}`;
}

function encryptPayload(subscription: PushSubscription, payload: Buffer) {
  const userPublicKey = decodeBase64Url(subscription.keys.p256dh);
  const authSecret = decodeBase64Url(subscription.keys.auth);
  if (userPublicKey.length !== 65 || authSecret.length < 16) throw new Error("Invalid subscription encryption keys.");

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const serverPublicKey = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(userPublicKey);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), userPublicKey, serverPublicKey]);
  const inputKeyMaterial = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, keyInfo, 32));
  const salt = randomBytes(16);
  const pseudorandomKey = createHmac("sha256", salt).update(inputKeyMaterial).digest();
  const contentKey = hkdfExpand(pseudorandomKey, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdfExpand(pseudorandomKey, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = createCipheriv("aes-128-gcm", contentKey, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  const keyLength = Buffer.from([serverPublicKey.length]);
  return Buffer.concat([salt, recordSize, keyLength, serverPublicKey, encrypted]);
}

async function sendToSubscription(subscription: PushSubscription, payload: Buffer, keys: NonNullable<ReturnType<typeof getVapidKeys>>) {
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "Authorization": createVapidAuthorization(subscription.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      "TTL": "86400",
      "Urgency": "high",
    },
    body: encryptPayload(subscription, payload),
  });
  return response.status;
}

export async function sendAdminOrderPush(order: { order_ref: string; total: number; currency?: string | null }) {
  const vapid = getVapidKeys();
  if (!vapid) return;

  const supabase = getExternalSupabaseAdmin();
  const { data, error } = await supabase.from("admin_push_subscriptions").select("endpoint,subscription");
  if (error) {
    console.error("Could not load admin push subscriptions:", error.message);
    return;
  }
  if (!data?.length) return;

  const payload = Buffer.from(JSON.stringify({
    title: `New order ${order.order_ref}`,
    body: `Total ${Number(order.total).toFixed(2)} ${order.currency || "TND"}`,
    url: "/orders",
    tag: `order-${order.order_ref}`,
  }));

  await Promise.all(data.map(async (row) => {
    try {
      const status = await sendToSubscription(row.subscription as PushSubscription, payload, vapid);
      if (status === 404 || status === 410) {
        await supabase.from("admin_push_subscriptions").delete().eq("endpoint", row.endpoint);
      } else if (status < 200 || status >= 300) {
        console.error(`Order push endpoint returned ${status}.`);
      }
    } catch (error) {
      console.error("Could not send order push:", error);
    }
  }));
}
