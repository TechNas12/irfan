"use client";

import { useEffect, useState } from "react";
import { adminApi } from "@/lib/admin";
import { useAuth } from "@/lib/AuthContext";
import { Badge, Card, ErrorNote, inputCls, PageHead } from "@/components/admin/ui";

export default function AccessPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = (search = q) => adminApi.users(search).then(setUsers).catch((e) => setError(e.message));
  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const toggle = async (u: any) => {
    const grant = !u.is_admin;
    if (!confirm(`${grant ? "Give" : "Remove"} admin access ${grant ? "to" : "from"} ${u.email}?`)) return;
    setBusy(u.id);
    setError(null);
    try {
      await adminApi.setAdmin(u.id, grant);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6">
      <PageHead
        title="Access"
        lead="Admins can open /admin, run ingestions, train models and change what production serves. Only registered users can be made admins."
      />
      <ErrorNote error={error} />
      <Card title="Users" aside={<input className={`${inputCls} w-64`} placeholder="Search email or name…" value={q} onChange={(e) => setQ(e.target.value)} />}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-normal">User</th>
                <th className="py-2 pr-4 font-normal">Email</th>
                <th className="py-2 pr-4 font-normal">Rated films</th>
                <th className="py-2 pr-4 font-normal">Role</th>
                <th className="py-2 font-normal" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-edge">
                  <td className="py-2 pr-4">{u.username}{u.id === user?.id && <span className="text-muted"> (you)</span>}</td>
                  <td className="py-2 pr-4 text-muted">{u.email}</td>
                  <td className="py-2 pr-4 tabular-nums">{u.watched}</td>
                  <td className="py-2 pr-4">{u.is_admin ? <Badge status="active">Admin</Badge> : <Badge>User</Badge>}</td>
                  <td className="py-2 text-right">
                    <button className="btn btn--secondary btn--sm" disabled={busy === u.id || (u.is_admin && u.id === user?.id)} onClick={() => toggle(u)}>
                      {u.is_admin ? "Remove admin" : "Make admin"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
