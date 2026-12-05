#!/usr/bin/env node

/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { readFileSync } from "node:fs";

import { OpenmeteoClient } from "./api/OpenmeteoClient.js";
import type { Scope, Forecast, Weather } from "./api/OpenmeteoClient.js";
import { NominatimClient } from "./api/NominatimClient.js";
import type { Coords } from "./api/NominatimClient.js";
import { z } from "zod";

const schema = z.object({ version: z.string() });
const { version } = schema.parse(
    JSON.parse(
        // oxlint-disable-next-line node/no-sync -- one-time read at startup
        readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ),
);

const weatherClient = new OpenmeteoClient("openmeteoutil.weatherfetcher");
const coordsClient = new NominatimClient("openmeteoutil.locationfetcher");

const validFlags = new Set([
    "current",
    "forecast",
    "help",
    "version",
    "clear",
    undefined,
]);

const helptext = `
Usage: openmeteoutil <city> [--current | --forecast]

Show weather for a city, using Open-Meteo data and OpenStreetMap
(Nominatim) for the location lookup.

Options:
  --current     Show the current weather (default)
  --forecast    Show the 7-day forecast
  --help        Show this help text and exit
  --version     Show the version and exit
  --clear       Clear all cached data

Examples:
  openmeteoutil Oslo
  openmeteoutil New York --forecast

Network:
  An internet connection is required to fetch new data.
  Cached results are used only while they are fresh (see Cache).

Cache:
  Results are stored in ~/.cache/openmeteoutil/
  Current weather is refreshed after 10 minutes, forecasts after 4 hours.

Exit status:
  0  Success
  1  Invalid arguments, city not found, or network error
`;

function printEnd(): void {
    console.error("Try 'openmeteoutil --help' for more information.");
    process.exit(1);
}

function printError(scope: string, e: unknown): void {
    console.error(
        `Could not ${scope}, received error: ${e instanceof Error ? e.message : String(e)}`,
    );
    printEnd();
}

function printWeather(data: Weather): void {
    console.log(`${data.display}:\n${data.temp}°C, wind ${data.wind}km/h`);
}

function printForecast(data: Forecast): void {
    console.log(`
      ${data.display}:
      `);

    const header = ["Date", "Min", "Max", "Windgusts"];
    const widths = [12, 8, 8, 10];

    const row = (cells: string[]): string =>
        cells.map((c, i) => c.padEnd(widths[i] ?? 10)).join("| ");

    console.log(row(header));
    console.log(widths.map((w) => "-".repeat(w)).join("+-"));

    for (const day of data.days) {
        console.log(
            row([day.date, `${day.min}°C`, `${day.max}°C`, `${day.gusts}km/h`]),
        );
    }
}

async function main(): Promise<void> {
    const allArgs: string[] = process.argv.slice(2);

    const flags: string[] = allArgs
        .filter((a) => a.startsWith("-"))
        .map((a) => a.replace(/^-+/u, ""))
        .map((a) => a.toLowerCase());

    const city: string = allArgs.filter((a) => !a.startsWith("-")).join(" ");

    const flag: string | undefined = flags.shift();

    if (flags.length > 0) {
        console.error(`openmeteoutil: can not parse more than one flag`);
        printEnd();
    }

    if (!validFlags.has(flag)) {
        console.error(`openmeteoutil: unrecognized option '${flag}'`);
        printEnd();
    }

    if (flag === "help") {
        console.log(helptext);
        process.exit(0);
    }

    if (flag === "version") {
        console.log(version);
        process.exit(0);
    }

    if (flag === "clear") {
        try {
            await weatherClient.clearForecastCache();
            await weatherClient.clearCurrentCache();
            await coordsClient.clearCache();
        } catch (error: unknown) {
            printError("clear cache", error);
        }
        console.log("Cache successfully cleared");
        process.exit(0);
    }

    if (!city) {
        console.error("Usage: 'openmeteoutil <city>'");
        printEnd();
    }

    const scope: Scope = flag === "forecast" ? "forecast" : "current";

    const coords: Coords = await coordsClient
        .getCoords({ city })
        .catch((error: unknown) => {
            printError("get city coords", error);
            process.exit(1);
        });

    if (scope === "forecast") {
        const out = await weatherClient
            .getForecast(coords)
            .catch((error: unknown) => {
                printError("get forecast", error);
                process.exit(1);
            });

        printForecast(out);
    } else {
        const out = await weatherClient
            .getWeather(coords)
            .catch((error: unknown) => {
                printError("get weather", error);
                process.exit(1);
            });

        printWeather(out);
    }
}

await main().catch((error: unknown) => {
    console.error(`Could not run openmeteoutil, got error: ${String(error)}`);
    process.exit(1);
});
