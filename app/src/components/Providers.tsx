
"use client";

import { useMemo } from "react";
import type { ComponentType, ReactNode } from "react";
import type { ConnectionConfig } from "@solana/web3.js";

import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";

import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { ENV } from "../config/env";

// Wallet Adapter'ın React 19 tipleri ile React 18 arasındaki
// TypeScript uyumsuzluğunu gideren yerel tip köprüsü.
type CompatibleConnectionProviderProps = {
  children: ReactNode;
  endpoint: string;
  config?: ConnectionConfig;
};

const CompatibleConnectionProvider =
  ConnectionProvider as unknown as ComponentType<CompatibleConnectionProviderProps>;

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    <CompatibleConnectionProvider
      endpoint={ENV.rpc}
      config={{ commitment: "confirmed" }}
    >
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </CompatibleConnectionProvider>
  );
}

