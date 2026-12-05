/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";

export class Cache<T extends z.ZodType> {
    private readonly path: string;
    private readonly schema: z.ZodRecord<z.ZodString, T>;

    public constructor(schema: T, name: string) {
        const xdg = process.env.XDG_CACHE_HOME;
        const base =
            xdg && path.isAbsolute(xdg) ? xdg : path.join(homedir(), ".cache");
        this.path = path.join(base, "openmeteoutil", name);
        this.schema = z.record(z.string(), schema);
    }

    private cachePromise: Promise<Record<string, z.infer<T>>> | undefined;
    public async get(): Promise<Record<string, z.infer<T>>> {
        const cache = await (this.cachePromise ??= this.load());
        return cache;
    }

    private async load(): Promise<Record<string, z.infer<T>>> {
        try {
            const raw = await readFile(this.path, "utf8");
            const result = this.schema.safeParse(JSON.parse(raw));
            if (!result.success) {
                return {};
            }
            return result.data;
        } catch (error) {
            if (
                error instanceof Error &&
                "code" in error &&
                error.code === "ENOENT"
            ) {
                return {};
            }
            throw new Error(
                `Could not load cache: ${error instanceof Error ? error.message : String(error)}`,
                { cause: error },
            );
        }
    }

    private async save(cache: Record<string, z.infer<T>>): Promise<void> {
        const temp = `${this.path}.${process.pid}.${randomUUID()}.tmp`;
        try {
            await mkdir(path.dirname(this.path), { recursive: true });
            await writeFile(temp, JSON.stringify(cache, null, 2), "utf8");
            await rename(temp, this.path);
        } catch (error) {
            await rm(temp, { force: true });
            throw new Error(
                `Could not save cache: ${error instanceof Error ? error.message : String(error)}`,
                { cause: error },
            );
        }
    }

    public async put(key: string, entry: z.infer<T>): Promise<void> {
        const cache: Record<string, z.infer<T>> = await this.get();
        cache[key] = entry;
        await this.save(cache);
    }

    public async pop(key: string): Promise<void> {
        const cache: Record<string, z.infer<T>> = await this.get();
        delete cache[key];
        await this.save(cache);
    }

    public async clear(): Promise<void> {
        await this.save({});
        this.cachePromise = Promise.resolve({});
    }
}
