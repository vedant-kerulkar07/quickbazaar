import { Client, Receiver } from "@upstash/qstash";

let client;
let clientToken;
let receiver;
let receiverKeys;

export const getQStashClient = () => {
    const token = process.env.QSTASH_TOKEN;
    if (!token) {
        throw new Error("QSTASH_TOKEN is not configured.");
    }

    if (!client || clientToken !== token) {
        client = new Client({ token, retry: false });
        clientToken = token;
    }

    return client;
};

export const getQStashReceiver = () => {
    const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
    const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
    if (!currentSigningKey || !nextSigningKey) {
        throw new Error("QStash signing keys are not configured.");
    }

    if (
        !receiver ||
        receiverKeys?.currentSigningKey !== currentSigningKey ||
        receiverKeys?.nextSigningKey !== nextSigningKey
    ) {
        receiver = new Receiver({
            currentSigningKey,
            nextSigningKey,
            devMode: false
        });
        receiverKeys = { currentSigningKey, nextSigningKey };
    }

    return receiver;
};

export const getBackendPublicOrigin = () => {
    const configuredUrl = process.env.BACKEND_PUBLIC_URL;
    if (!configuredUrl) {
        throw new Error("BACKEND_PUBLIC_URL is not configured.");
    }

    let url;
    try {
        url = new URL(configuredUrl);
    } catch {
        throw new Error("BACKEND_PUBLIC_URL must be an absolute URL.");
    }

    const isLocalHost = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (
        (url.protocol !== "https:" && !(isLocalHost && url.protocol === "http:")) ||
        url.username ||
        url.password ||
        (url.pathname !== "/" && url.pathname !== "") ||
        url.search ||
        url.hash
    ) {
        throw new Error(
            "BACKEND_PUBLIC_URL must be an HTTPS origin without a path, query, or credentials."
        );
    }

    return url.origin;
};

export const getQStashEndpointUrl = (pathname) =>
    new URL(pathname, `${getBackendPublicOrigin()}/`).toString();

export const getQStashRequestUrl = (request) =>
    new URL(request.originalUrl, `${getBackendPublicOrigin()}/`).toString();
