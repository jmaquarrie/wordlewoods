import { readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'

const output = new URL('../dist/',import.meta.url)
const files = (await readdir(output,{recursive:true,withFileTypes:true}))
  .filter(entry => entry.isFile())
  .map(entry => '/' + relative(fileURLToPath(output),join(entry.parentPath,entry.name)))
  .filter(path => !['/sw.js','/index.html'].includes(path) && !path.startsWith('/downloads/'))
const index = await readFile(new URL('index.html',output))
const hash = createHash('sha256').update(index)
for (const file of files.sort()) hash.update(await readFile(new URL(file.slice(1),output)))
const template = await readFile(new URL('sw.js',output),'utf8')
await writeFile(new URL('sw.js',output),template.replace('__BUILD_ID__',hash.digest('hex').slice(0,12))
  .replace('__SHELL_ASSETS__',JSON.stringify(['/',...files])))
