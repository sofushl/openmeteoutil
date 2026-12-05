/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import type { z } from "zod";

export class HttpClient {
    protected user_agent: string;

    public constructor(user_agent: string) {
        this.user_agent = user_agent;
    }

    protected async get<T extends z.ZodType>(
        schema: T,
        url: string,
        ms: number,
    ): Promise<z.infer<T>> {
        const res = await fetch(url, {
            headers: {
                "User-Agent": this.user_agent,
            },
            signal: AbortSignal.timeout(ms),
        }).catch((error: unknown) => {
            throw new Error(
                `Could not reach endpoint ${url}: ${error instanceof Error ? error.message : String(error)}`,
            );
        });

        if (!res.ok) {
            throw new Error(`Endpoint ${url} returned status: ${res.status}`);
        }

        const out: unknown = await res.json().catch((error: unknown) => {
            throw new Error(
                `Could not get json ${url}: ${error instanceof Error ? error.message : String(error)}`,
            );
        });

        try {
            return schema.parse(out);
        } catch (error) {
            throw new Error(
                `Unexpected response from ${url}: ${error instanceof Error ? error.message : String(error)}`,
                { cause: error },
            );
        }
    }
}
