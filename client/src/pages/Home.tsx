import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { getLoginUrl } from "@/const";
import "@/styles/glitch.css";

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="text-center max-w-2xl">
          <h1 className="glitch-title text-5xl md:text-7xl mb-6">
            SEXSUX
          </h1>
          <p className="text-cyan-400 text-2xl mb-4 font-bold">
            <span className="terminal-bracket">[</span>
            COLOR PREDICTION BETTING
            <span className="terminal-bracket">]</span>
          </p>
          <p className="text-gray-400 text-lg mb-8 leading-relaxed">
            Experience the ultimate high-speed betting platform. Predict colors every minute,
            win big with our transparent payout system. USDT and BTC deposits available.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
            {isAuthenticated ? (
              <>
                <Button
                  className="glitch-button px-8 py-6 text-lg"
                  onClick={() => setLocation("/game")}
                >
                  PLAY NOW
                </Button>
                <Button
                  className="glitch-button-red px-8 py-6 text-lg"
                  onClick={() => setLocation("/admin")}
                >
                  ADMIN PANEL
                </Button>
              </>
            ) : (
              <Button
                className="glitch-button px-8 py-6 text-lg"
                onClick={() => (window.location.href = getLoginUrl())}
              >
                LOGIN TO PLAY
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
            <div className="glitch-border p-6 rounded">
              <p className="text-cyan-400 text-sm uppercase mb-2 font-bold">1-Minute Rounds</p>
              <p className="text-gray-400 text-sm">Fast-paced action with instant results</p>
            </div>
            <div className="glitch-border p-6 rounded">
              <p className="text-cyan-400 text-sm uppercase mb-2 font-bold">Crypto Deposits</p>
              <p className="text-gray-400 text-sm">USDT & BTC with real-time conversion</p>
            </div>
            <div className="glitch-border p-6 rounded">
              <p className="text-cyan-400 text-sm uppercase mb-2 font-bold">Transparent Payouts</p>
              <p className="text-gray-400 text-sm">Fair odds with automated settlements</p>
            </div>
          </div>
        </div>
      </div>

      <footer className="border-t border-gray-800 p-4 text-center text-gray-500 text-xs">
        <p>
          <span className="terminal-bracket">[</span> SEXSUX BETTING PLATFORM v1.0
          <span className="terminal-bracket">]</span>
        </p>
      </footer>
    </div>
  );
}
