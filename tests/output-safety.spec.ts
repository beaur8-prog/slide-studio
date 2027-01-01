import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { nativeDesktop } from "./helpers/native-desktop";

const { createAtomicWriter } = createRequire(import.meta.url)("../electron/atomic-write.cjs");

for (const extension of ["pptx", "pdf", "json"]) {
  test(`a newer .${extension} from another program survives the appended-extension confirmation`, async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "slide-confirm-"));
    try {
      const app = await nativeDesktop(root, root);
      const chosen = path.join(root, "작업 자료"), final = chosen + "." + extension;
      await fs.writeFile(final, "original");
      app.replies.push({ canceled: false, filePath: chosen }, {
        // The other editor saves before the user answers the overwrite question.
        async then(accept: (result: unknown) => void) {
          await fs.writeFile(final, "newer edit");
          accept({ response: 0 });
        },
      });
      const save = extension === "pptx" ? app.save() : extension === "pdf" ?
        app.call("export-pdf", "test.pdf") : app.call("save-recovery-data", {
          name: "record.json", data: new Uint8Array([1, 2]), extension: "json",
        });
      await expect(save).rejects.toMatchObject({ code: "SLIDE_FILE_CHANGED" });
      expect(await fs.readFile(final, "utf8")).toBe("newer edit");
      expect(await fs.readdir(root)).toEqual([path.basename(final)]);
      expect(app.dialogs.map(d => d.kind)).toEqual(["Save", "MessageBox"]);
    } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
}

test("a PDF export cannot replace a presentation even if the dialog returns its full path", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "slide-export-"));
  try {
    const app = await nativeDesktop(root, root), source = path.join(root, "한글.PPTX");
    await fs.writeFile(source, "slides");
    app.replies.push({ canceled: false, filePath: source });
    expect(await app.call("export-pdf", "print.pdf")).toBe(source + ".pdf");
    expect(await fs.readFile(source, "utf8")).toBe("slides");
    expect(await fs.readFile(source + ".pdf", "utf8")).toBe("%PDF-test");
    app.replies.push({ canceled: false, filePath: source }, { response: 1 });
    expect(await app.call("export-pdf", "print.pdf")).toBeNull();
    expect(await fs.readFile(source, "utf8")).toBe("slides");
    expect(await fs.readFile(source + ".pdf", "utf8")).toBe("%PDF-test");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test("saving an existing long filename does not exceed the temporary file name limit", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "slide-long-"));
  try {
    const name = "한글-" + "a".repeat(223) + ".pptx";
    const file = path.join(root, name);
    await fs.writeFile(file, "original");
    await createAtomicWriter()(file, Buffer.from("edited"));
    expect(await fs.readFile(file, "utf8")).toBe("edited");
    expect(await fs.readdir(root)).toEqual([name]);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test("a failed exclusive create cannot delete a pre-existing file", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "slide-collision-"));
  try {
    let other = "";
    const writer = createAtomicWriter({
      ...fs,
      writeFile: async (temporary: string, data: Buffer, options: any) => {
        other = temporary;
        await fs.writeFile(other, "other writer");
        await fs.writeFile(temporary, data, options);
      },
    });
    const file = path.join(root, "검수.pptx");
    await fs.writeFile(file, "original");
    await expect(writer(file, Buffer.from("edited"))).rejects.toMatchObject({ code: "EEXIST" });
    expect(await fs.readFile(file, "utf8")).toBe("original");
    expect(await fs.readFile(other, "utf8")).toBe("other writer");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

for (const code of ["ENOSPC", "EPERM"]) {
  test(`${code} leaves the original intact, removes partial data and allows retry`, async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "slide-write-"));
    try {
      const file = path.join(root, "검수.pptx");
      await fs.writeFile(file, "original");
      const fail = () => { throw Object.assign(new Error(code), { code }); };
      const writer = createAtomicWriter({
        ...fs,
        writeFile: async (temp: string, data: Buffer, options: any) => {
          await fs.writeFile(temp, code === "ENOSPC" ? data.subarray(0, 2) : data, options);
          if (code === "ENOSPC") fail();
        },
        rename: fail,
      });
      await expect(writer(file, Buffer.from("edited"))).rejects.toMatchObject({ code });
      expect(await fs.readFile(file, "utf8")).toBe("original");
      expect(await fs.readdir(root)).toEqual(["검수.pptx"]);
      await createAtomicWriter()(file, Buffer.from("edited"));
      expect(await fs.readFile(file, "utf8")).toBe("edited");
    } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
}
