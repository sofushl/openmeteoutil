/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import type { Coords } from "./NominatimClient.js";
import { z } from "zod";
import { HttpClient } from "./HttpClient.js";
import { Cache } from "../Cache.js";

const apiLink = (
    { lat, lon }: Omit<Coords, "display" | "city">,
    scope: Scope,
): string =>
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&${
        scope === "current"
            ? "current=temperature_2m,wind_speed_10m"
            : "daily=temperature_2m_max,temperature_2m_min,wind_gusts_10m_max"
    }&timezone=auto`;

export type Scope = "forecast" | "current";

const WeatherSchema = z.object({
    display: z.optional(z.string()),
    time: z.number(),
    temp: z.number(),
    wind: z.number(),
});

const ForecastDaySchema = z.object({
    date: z.string(),
    max: z.number(),
    min: z.number(),
    gusts: z.number(),
});

const ForecastSchema = z.object({
    days: z.array(ForecastDaySchema),
    time: z.number(),
    display: z.optional(z.string()),
});

export type Weather = z.infer<typeof WeatherSchema>;
export type ForecastDay = z.infer<typeof ForecastDaySchema>;
export type Forecast = z.infer<typeof ForecastSchema>;

const CurrentCache = new Cache(WeatherSchema, "current.json");
const ForecastCache = new Cache(ForecastSchema, "forecast.json");

const CurrentApiSchema = z.object({
    current: z.object({
        temperature_2m: z.number(),
        wind_speed_10m: z.number(),
    }),
});

const ForecastApiSchema = z.object({
    daily: z.object({
        time: z.array(z.string()),
        temperature_2m_max: z.array(z.number()),
        temperature_2m_min: z.array(z.number()),
        wind_gusts_10m_max: z.array(z.number()),
    }),
});

const cacheKey = ({ lat, lon }: Omit<Coords, "display" | "city">): string =>
    [lat, lon].join(":");

export class OpenmeteoClient extends HttpClient {
    private readonly outdatedForecast: number;
    private readonly outdatedWeather: number;
    private readonly timeout: number;

    public constructor(
        user_agent: string,
        outdatedForecast: number = 4 * 60 * 60 * 1000,
        outdatedWeather: number = 10 * 60 * 1000,
        timeoutMs: number = 10_000,
    ) {
        super(user_agent);
        this.outdatedWeather = outdatedWeather;
        this.outdatedForecast = outdatedForecast;
        this.timeout = timeoutMs;
    }

    public async getWeather({ lat, lon, display }: Coords): Promise<Weather> {
        const cache = await CurrentCache.get();
        const value = cache[cacheKey({ lat, lon })];

        if (value && Date.now() - value.time < this.outdatedWeather) {
            return value;
        }

        const data = await this.get(
            CurrentApiSchema,
            apiLink({ lat, lon }, "current"),
            this.timeout,
        );

        const out: Weather = {
            time: Date.now(),
            temp: data.current.temperature_2m,
            wind: data.current.wind_speed_10m,
            display,
        };

        await CurrentCache.put(cacheKey({ lat, lon }), out);

        return out;
    }

    public async getForecast({ lat, lon, display }: Coords): Promise<Forecast> {
        const cache = await ForecastCache.get();
        const value = cache[cacheKey({ lat, lon })];

        if (value && Date.now() - value.time < this.outdatedForecast) {
            return value;
        }

        const data = await this.get(
            ForecastApiSchema,
            apiLink({ lat, lon }, "forecast"),
            this.timeout,
        );

        const dayData = data.daily;

        const outWeatherData: ForecastDay[] = [];

        for (let i = 0; i < 7; i++) {
            const date = dayData.time[i];
            const max = dayData.temperature_2m_max[i];
            const min = dayData.temperature_2m_min[i];
            const gusts = dayData.wind_gusts_10m_max[i];

            if (
                date === undefined ||
                max === undefined ||
                min === undefined ||
                gusts === undefined
            ) {
                throw new Error("Response was invalid");
            }

            outWeatherData.push({ date, max, min, gusts });
        }

        const out: Forecast = {
            time: Date.now(),
            days: outWeatherData,
            display,
        };

        await ForecastCache.put(cacheKey({ lat, lon }), out);

        return out;
    }

    public async clearForecastCache(): Promise<void> {
        await ForecastCache.clear();
    }

    public async clearCurrentCache(): Promise<void> {
        await CurrentCache.clear();
    }
}
