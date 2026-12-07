import { NextResponse } from 'next/server'

export async function GET(req: Request) {
  return NextResponse.redirect(new URL('/dashboard', req.url), 303)
}

export async function POST(req: Request) {
  return NextResponse.redirect(new URL('/dashboard?shared=1', req.url), 303)
}
