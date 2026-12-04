/*
 * Copyright (C) 2026 Sofus Højberg Lind
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";

export class Cache<T extends z.ZodType> {
    private file: string;
    private schema: z.ZodRecord<z.ZodString, T>;

    public constructor(schema: T, file: string) {
        this.file = join(homedir(), ".cache", "openmeteoutil", file);
        this.schema = z.record(z.string(), schema);
    }

    private cachePromise: Promise<Record<string, z.infer<T>>> | undefined;
    public get = () => (this.cachePromise ??= this.load());

    private async load(): Promise<Record<string, z.infer<T>>> {
        let raw: string;
        try {
            raw = await readFile(this.file, "utf-8");
            const result = this.schema.safeParse(JSON.parse(raw));
            if (!result.success) return {};
            return result.data;
        } catch (e) {
            throw new Error(
                `Could not load cache: ${e instanceof Error ? e.message : String(e)}`,
                { cause: e },
            );
        }
    }

    private async save(cache: Record<string, z.infer<T>>): Promise<void> {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(this.file, JSON.stringify(cache, null, 2), "utf-8");
    }

    public async put(key: string, entry: z.infer<T>) {
        let cache: Record<string, z.infer<T>> = await this.get();
        cache[key] = entry;
        await this.save(cache);
    }

    public async pop(key: string) {
        let cache: Record<string, z.infer<T>> = await this.get();
        delete cache[key];
        await this.save(cache);
    }

    public async clear() {
        await this.save({});
    }
}
