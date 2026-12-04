/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { z } from "zod";
import { HttpClient } from "./HttpClient.js";
import { Cache } from "../Cache.js";

export type Location = {
    city: string;
    state?: string;
    country?: string;
};

const NominatimSchema = z.array(
    z.object({
        lat: z.coerce.number(),
        lon: z.coerce.number(),
        display_name: z.string(),
    }),
);

const CoordsSchema = z.object({
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    display: z.string(),
    city: z.string(),
});

export type Coords = z.infer<typeof CoordsSchema>;

const CoordCache = new Cache(CoordsSchema, "cities.json");

const apiLink = ({ city, state = "", country = "" }: Location): string =>
    `https://nominatim.openstreetmap.org/search?` +
    `city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}&country=${encodeURIComponent(country)}` +
    `&format=json&limit=1`;

const cacheKey = ({ city, state = "", country = "" }: Location): string =>
    [country, state, city].join(":");

export class NominatimClient extends HttpClient {
    public async getCoords(input: Location): Promise<Coords> {
        const cache = await CoordCache.get();
        const value = cache[cacheKey(input)];

        if (value) return value;

        const data = await this.get(NominatimSchema, apiLink(input));

        if (!data[0]) throw new Error("Response was empty");

        const result = {
            lat: data[0].lat,
            lon: data[0].lon,
            display: data[0].display_name,
            city: input.city,
        };

        await CoordCache.put(cacheKey(input), result);

        return result;
    }

    public async clearCache() {
        await CoordCache.clear();
    }
}
