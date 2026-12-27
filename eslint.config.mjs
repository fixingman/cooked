import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", ".context/**", "public/**", "next-env.d.ts"] },
  ...nextVitals,
  ...nextTs,
  {
    // Advice for the React Compiler, which this app doesn't use. The code it flags (refs that always
    // hold the latest value, reading storage after mounting) is deliberate.
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
];

export default config;
