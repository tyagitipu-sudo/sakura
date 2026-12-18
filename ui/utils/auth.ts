import { JWT, JWTDecodeParams, JWTEncodeParams } from "next-auth/jwt";
import * as jose from "jose";
import { serversList } from "./mango";

export const encode = async (params: JWTEncodeParams): Promise<string> => {
    const jwt = await new jose.SignJWT(params.token!)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setIssuer("urn:sakura:issuer")
        .setAudience("urn:sakura:audience")
        .sign(Buffer.from(process.env.NEXTAUTH_SECRET!, "utf8"));

    return jwt;
};

export const decode = async (params: JWTDecodeParams): Promise<JWT | null> => {
    const { payload } = await jose.jwtVerify(
        params.token!,
        Buffer.from(process.env.NEXTAUTH_SECRET!, "utf8"),
        {
            issuer: "urn:sakura:issuer",
            audience: "urn:sakura:audience",
        },
    );

    return payload;
};

export const signInAndRegister = async (
    authToken: string,
    anonToken: string | undefined,
): Promise<Response | null> => {
    const output = await serversList();
    if (!output || output.length === 0) {
        return null;
    }
    // This runs on the Next.js server, which can't use a path-only address
    // ("/gs", used behind the gateway), so reach the game server directly.
    const internal =
        process.env.GAME_SERVER_INTERNAL_URL || "http://127.0.0.1:8090";
    const servers = output.map((s: any) =>
        String(s.url).startsWith("/") ? internal : s.url,
    );

    let res;

    const register = async (
        server: string,
        anonToken: string | undefined,
    ): Promise<Response> => {
        const body: { [key: string]: string } = {};

        if (anonToken) {
            body.anonToken = anonToken;
        }

        return await fetch(`${server}/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: authToken,
            },
            body: JSON.stringify(body),
        });
    };

    if (anonToken) {
        const options = {
            method: "GET",
            headers: {
                Authorization: anonToken,
            },
        };

        res = await fetch(`${servers[0]}/verify`, options);
        if (res.status === 200) {
            return await register(servers[0], anonToken);
        } else {
            return await register(servers[0], undefined);
        }
    } else {
        return await register(servers[0], undefined);
    }
};
