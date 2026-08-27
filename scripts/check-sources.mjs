import {execFileSync} from "node:child_process";
import {readdir, readFile} from "node:fs/promises";
import {extname, join, relative} from "node:path";

const ROOT = new URL("../", import.meta.url);
const SOURCE_DIRECTORIES = ["platforms/chrome", "scripts", "tests"];

async function collect(directory) {
    const entries = await readdir(new URL(`${directory}/`, ROOT), {withFileTypes: true});
    const files = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) files.push(...await collect(path));
        else files.push(path);
    }
    return files;
}

const files = (await Promise.all(SOURCE_DIRECTORIES.map(collect))).flat().sort();
for (const file of files) {
    const extension = extname(file);
    if (extension === ".js" || extension === ".mjs") {
        execFileSync(process.execPath, ["--check", file], {cwd: ROOT, stdio: "pipe"});
    }
    else if (extension === ".json") {
        JSON.parse(await readFile(new URL(file, ROOT), "utf8"));
    }
}

console.log(`Checked ${files.length} source and fixture files from ${relative(process.cwd(), ROOT.pathname) || "."}.`);
