import { SignJWT, jwtVerify } from "jose";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Role } from "@prisma/client";
import { env } from "../env";
import { db } from "../db";

const key = new TextEncoder().encode(env.JWT_SECRET);
const TTL_DAYS = 30;

export interface SessionUser {
  id: string;
  role: Role;
}

export async function issueToken(user: SessionUser): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${TTL_DAYS}d`)
    .sign(key);
}

/** Сайт хранит токен в httpOnly-cookie, приложение — в SecureStore и шлёт заголовком Authorization */
export function setSessionCookie(reply: FastifyReply, token: string) {
  reply.setCookie("mg_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL_DAYS * 86400,
  });
}

export async function getUser(req: FastifyRequest): Promise<SessionUser | null> {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : req.cookies?.mg_session;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    if (!payload.sub) return null;
    // Роль перечитываем из БД: снятие прав модератора действует сразу
    const u = await db.user.findFirst({ where: { id: payload.sub, deletedAt: null }, select: { id: true, role: true } });
    return u;
  } catch {
    return null;
  }
}

export async function requireUser(req: FastifyRequest, reply: FastifyReply): Promise<SessionUser | null> {
  const u = await getUser(req);
  if (!u) {
    reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  return u;
}

/** moderator — новости и афиша; manager — реклама; admin — всё */
export async function requireRole(req: FastifyRequest, reply: FastifyReply, ...roles: Role[]): Promise<SessionUser | null> {
  const u = await requireUser(req, reply);
  if (!u) return null;
  if (u.role === "admin" || roles.includes(u.role)) return u;
  reply.code(403).send({ error: "forbidden" });
  return null;
}
