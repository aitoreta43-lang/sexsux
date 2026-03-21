import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import "@/styles/glitch.css";

export default function Admin() {
  const { user } = useAuth();

  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-red-500 text-4xl font-bold">ACCESS DENIED</h1>
          <p className="text-gray-400 mt-4">Admin access required</p>
        </div>
      </div>
    );
  }

  const statsQuery = trpc.admin.getPlatformStats.useQuery();
  const gameConfigQuery = trpc.admin.getGameConfig.useQuery();
  const pendingWithdrawalsQuery = trpc.admin.getPendingWithdrawals.useQuery();

  const approveWithdrawalMutation = trpc.admin.approveWithdrawal.useMutation({
    onSuccess: () => {
      toast.success("Withdrawal approved");
      pendingWithdrawalsQuery.refetch();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to approve");
    },
  });

  const stats = statsQuery.data;
  const config = gameConfigQuery.data;
  const withdrawals = pendingWithdrawalsQuery.data || [];

  return (
    <div className="min-h-screen bg-black p-4 md:p-8">
      <div className="mb-8 text-center">
        <h1 className="glitch-title text-4xl md:text-5xl mb-4">ADMIN PANEL</h1>
        <p className="text-cyan-400 text-lg">
          <span className="terminal-bracket">[</span>
          Platform Management
          <span className="terminal-bracket">]</span>
        </p>
      </div>

      <div className="max-w-7xl mx-auto space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="glitch-border p-6">
            <p className="text-cyan-400 text-sm uppercase mb-2">Platform Balance</p>
            <p className="text-2xl font-bold text-green-400">${stats?.platformBalanceUsd || 0}</p>
          </Card>
          <Card className="glitch-border p-6">
            <p className="text-cyan-400 text-sm uppercase mb-2">Active Users</p>
            <p className="text-2xl font-bold text-cyan-400">{stats?.activeUsersCount || 0}</p>
          </Card>
          <Card className="glitch-border p-6">
            <p className="text-cyan-400 text-sm uppercase mb-2">Total Rounds</p>
            <p className="text-2xl font-bold text-cyan-400">{stats?.totalRoundsCompleted || 0}</p>
          </Card>
          <Card className="glitch-border p-6">
            <p className="text-cyan-400 text-sm uppercase mb-2">Total Users</p>
            <p className="text-2xl font-bold text-green-400">{stats?.totalUsersCount || 0}</p>
          </Card>
        </div>

        <Card className="glitch-border-red p-8">
          <h2 className="text-2xl font-bold text-red-400 mb-6 uppercase tracking-widest">
            <span className="terminal-bracket">[</span> Pending Withdrawals ({withdrawals.length})
            <span className="terminal-bracket">]</span>
          </h2>

          <div className="space-y-4">
            {withdrawals.length === 0 ? (
              <p className="text-gray-400">No pending withdrawals</p>
            ) : (
              withdrawals.map((wd: any) => (
                <div key={wd.id} className="border border-red-500 p-4 rounded">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <p className="text-cyan-400 font-bold">User ID: {wd.userId}</p>
                      <p className="text-gray-400 text-sm">
                        {wd.amountUsd} USD ({wd.amountCrypto} {wd.cryptoType})
                      </p>
                      <p className="text-gray-500 text-xs mt-1">To: {wd.toAddress}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      className="glitch-button-green text-xs"
                      onClick={() => approveWithdrawalMutation.mutate({ withdrawalId: wd.id })}
                    >
                      Approve
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
