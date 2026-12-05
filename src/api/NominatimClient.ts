/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { z } from "zod";
import { HttpClient } from "./HttpClient.js";
import { Cache } from "../Cache.js";
import { setTimeout } from "node:timers/promises";

export interface Location {
    city: string;
    state?: string;
    country?: string;
}

const NominatimSchema = z.array(
    z.object({
        lat: z.coerce.number(),
        lon: z.coerce.number(),
        display_name: z.string(),
    }),
);

const CoordsSchema = z.object({
    lat: z.number(),
    lon: z.number(),
    display: z.string(),
    city: z.string(),
});

export type Coords = z.infer<typeof CoordsSchema>;

const CoordCache = new Cache(CoordsSchema, "cities.json");

let nextSlot: number = 0;

const throttle = async (): Promise<void> => {
    const now = Date.now();
    const start = Math.max(now, nextSlot);
    nextSlot = start + 1100;
    await setTimeout(start - now);
};

const apiLink = ({ city, state = "", country = "" }: Location): string =>
    `https://nominatim.openstreetmap.org/search?` +
    `city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}&country=${encodeURIComponent(country)}` +
    `&format=json&limit=1`;

const cacheKey = ({ city, state = "", country = "" }: Location): string =>
    [country, state, city].join(":").toLowerCase();

export class NominatimClient extends HttpClient {
    private readonly timeout: number;

    public constructor(user_agent: string, timeoutMs: number = 10_000) {
        super(user_agent);
        this.timeout = timeoutMs;
    }
    public async getCoords(input: Location): Promise<Coords> {
        const cache = await CoordCache.get();
        const value = cache[cacheKey(input)];

        if (value) {
            return value;
        }

        await throttle();
        const data = await this.get(
            NominatimSchema,
            apiLink(input),
            this.timeout,
        );

        if (!data[0]) {
            throw new Error("Response was empty");
        }

        const result = {
            lat: data[0].lat,
            lon: data[0].lon,
            display: data[0].display_name,
            city: input.city,
        };

        await CoordCache.put(cacheKey(input), result);

        return result;
    }

    public async clearCache(): Promise<void> {
        await CoordCache.clear();
    }
}
