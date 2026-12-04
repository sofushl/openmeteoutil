/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { type z } from "zod";

export class HttpClient {
    protected user_agent: string;

    public constructor(user_agent: string) {
        this.user_agent = user_agent;
    }

    protected async get<T extends z.ZodType>(
        schema: T,
        url: string,
    ): Promise<z.infer<T>> {
        const res = await fetch(url, {
            headers: {
                "User-Agent": this.user_agent,
            },
        }).catch((e) => {
            throw new Error(
                `Could not reach endpoint ${url}: ${e instanceof Error ? e.message : String(e)}`,
            );
        });

        if (!res.ok)
            throw new Error(
                `Endpoint ${url} returned status: ${res.status}: ${url}`,
            );

        const out: unknown = await res.json().catch((e) => {
            throw new Error(
                `Could not get json ${url}: ${e instanceof Error ? e.message : String(e)}`,
            );
        });
        return schema.parse(out);
    }
}
