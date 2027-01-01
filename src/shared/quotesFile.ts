import fs from 'fs'
import path from 'path'
import { defaultQuotesFileText, parseQuotesFile, pickLaunchQuote, LAUNCH_QUOTES } from './quotes'

export function quotesFilePath(root: string): string {
  return path.join(root, 'quotes.txt')
}

export function ensureQuotesFile(root: string): string {
  fs.mkdirSync(root, { recursive: true })
  const file = quotesFilePath(root)
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, defaultQuotesFileText(), 'utf8')
  }
  return file
}

export function loadLaunchQuote(root: string, random: () => number = Math.random): string {
  try {
    const file = ensureQuotesFile(root)
    const pool = parseQuotesFile(fs.readFileSync(file, 'utf8'))
    return pickLaunchQuote(random, pool)
  } catch {
    return pickLaunchQuote(random, LAUNCH_QUOTES)
  }
}

export function restoreDefaultQuotes(root: string): string {
  fs.mkdirSync(root, { recursive: true })
  const file = quotesFilePath(root)
  if (fs.existsSync(file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    fs.copyFileSync(file, path.join(root, `quotes-backup-${stamp}.txt`))
  }
  fs.writeFileSync(file, defaultQuotesFileText(), 'utf8')
  return file
}
