import { useEffect, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import "@/styles/glitch.css";

export default function Game() {
  const { isAuthenticated } = useAuth();
  const [countdown, setCountdown] = useState(60);
  const [selectedColor, setSelectedColor] = useState<"red" | "green" | "violet" | null>(null);
  const [betAmount, setBetAmount] = useState("");
  const [isPlacingBet, setIsPlacingBet] = useState(false);

  const gameStatusQuery = trpc.game.getStatus.useQuery(undefined, {
    refetchInterval: 5000,
  });

  const balanceQuery = trpc.wallet.getBalance.useQuery(undefined, {
    refetchInterval: 3000,
  });

  const placeBetMutation = trpc.game.placeBet.useMutation({
    onSuccess: () => {
      toast.success("Bet placed successfully!");
      setBetAmount("");
      setSelectedColor(null);
      balanceQuery.refetch();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to place bet");
    },
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 60));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handlePlaceBet = async () => {
    if (!selectedColor || !betAmount) {
      toast.error("Please select a color and enter an amount");
      return;
    }

    const amount = parseFloat(betAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setIsPlacingBet(true);
    try {
      await placeBetMutation.mutateAsync({
        prediction: selectedColor,
        amountUsd: amount,
      });
    } finally {
      setIsPlacingBet(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <h1 className="glitch-title text-4xl mb-8">SexSux Betting</h1>
          <p className="text-cyan-400 mb-8 text-xl">Please log in to play</p>
        </div>
      </div>
    );
  }

  const balance = balanceQuery.data?.balanceUsd || 0;
  const gameConfig = gameStatusQuery.data?.config;

  return (
    <div className="min-h-screen bg-black p-4 md:p-8">
      <div className="mb-8 text-center">
        <h1 className="glitch-title text-4xl md:text-5xl mb-4">SEXSUX</h1>
        <p className="text-cyan-400 text-lg">
          <span className="terminal-bracket">[</span>
          Color Prediction Betting
          <span className="terminal-bracket">]</span>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-7xl mx-auto">
        <div className="lg:col-span-2">
          <Card className="glitch-border mb-8 p-8 text-center">
            <p className="text-cyan-400 text-xl mb-4">Next Round In</p>
            <div className="countdown-timer">{countdown}s</div>
            <p className="text-gray-400 mt-4 text-sm">
              Round #{gameStatusQuery.data?.currentRoundNumber || 0}
            </p>
          </Card>

          <Card className="glitch-border p-8 mb-8">
            <h2 className="text-2xl font-bold text-cyan-400 mb-6 uppercase tracking-widest">
              <span className="terminal-bracket">[</span> Select Color <span className="terminal-bracket">]</span>
            </h2>

            <div className="grid grid-cols-3 gap-4 mb-8">
              <button
                onClick={() => setSelectedColor("red")}
                className={`color-button color-button-red ${
                  selectedColor === "red" ? "ring-2 ring-red-500" : ""
                }`}
              >
                RED
              </button>

              <button
                onClick={() => setSelectedColor("green")}
                className={`color-button color-button-green ${
                  selectedColor === "green" ? "ring-2 ring-green-500" : ""
                }`}
              >
                GREEN
              </button>

              <button
                onClick={() => setSelectedColor("violet")}
                className={`color-button color-button-violet ${
                  selectedColor === "violet" ? "ring-2 ring-violet-500" : ""
                }`}
              >
                VIOLET
              </button>
            </div>

            {selectedColor && (
              <div className="text-center mb-6">
                <p className="text-cyan-400 text-lg">
                  Selected: <span className="font-bold uppercase">{selectedColor}</span>
                </p>
              </div>
            )}
          </Card>

          <Card className="glitch-border p-8">
            <h2 className="text-2xl font-bold text-cyan-400 mb-6 uppercase tracking-widest">
              <span className="terminal-bracket">[</span> Bet Amount <span className="terminal-bracket">]</span>
            </h2>

            <div className="mb-6">
              <label className="block text-gray-400 mb-2 text-sm">Amount (USD)</label>
              <Input
                type="number"
                placeholder="Enter amount"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="glitch-input w-full"
              />
              <p className="text-gray-500 text-xs mt-2">
                Min: ${gameConfig?.minimumBet} | Max: ${gameConfig?.maximumBet}
              </p>
            </div>

            <Button
              onClick={handlePlaceBet}
              disabled={!selectedColor || !betAmount || isPlacingBet}
              className="glitch-button w-full"
            >
              {isPlacingBet ? "Placing Bet..." : "Place Bet"}
            </Button>
          </Card>
        </div>

        <div>
          <Card className="glitch-border-red p-8 mb-8">
            <p className="text-red-400 text-sm uppercase tracking-widest mb-2">
              <span className="terminal-bracket">[</span> Balance <span className="terminal-bracket">]</span>
            </p>
            <div className="balance-display">${balance.toFixed(2)}</div>
            <p className="text-gray-400 text-xs mt-4">Available for betting</p>
          </Card>

          <Card className="glitch-border p-6 mb-8">
            <p className="text-cyan-400 text-sm uppercase tracking-widest mb-4">
              <span className="terminal-bracket">[</span> Status <span className="terminal-bracket">]</span>
            </p>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Game:</span>
                <span className={gameStatusQuery.data?.config?.isGameActive ? "text-green-400" : "text-red-400"}>
                  {gameStatusQuery.data?.config?.isGameActive ? "ACTIVE" : "INACTIVE"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">House Edge:</span>
                <span className="text-cyan-400">{gameConfig?.houseEdgePercent}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Rounds:</span>
                <span className="text-cyan-400">{gameStatusQuery.data?.currentRoundNumber}</span>
              </div>
            </div>
          </Card>

          <Card className="glitch-border p-6">
            <p className="text-cyan-400 text-sm uppercase tracking-widest mb-4">
              <span className="terminal-bracket">[</span> Menu <span className="terminal-bracket">]</span>
            </p>
            <div className="space-y-2">
              <Button variant="outline" className="w-full text-xs">
                Wallet
              </Button>
              <Button variant="outline" className="w-full text-xs">
                History
              </Button>
              <Button variant="outline" className="w-full text-xs">
                Profile
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
