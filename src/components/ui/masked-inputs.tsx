"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { lookupCep, maskCep, maskCpfCnpj, maskPhone, maskUf, onlyDigits, type CepAddress } from "@/lib/br";

type Base = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onValue: (v: string) => void;
};

export function PhoneInput({ value, onValue, ...rest }: Base) {
  return (
    <Input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="(11) 99999-9999"
      maxLength={15}
      {...rest}
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onValue(maskPhone(e.target.value))}
    />
  );
}

export function DocumentInput({ value, onValue, ...rest }: Base) {
  return (
    <Input
      inputMode="numeric"
      placeholder="CPF ou CNPJ"
      maxLength={18}
      {...rest}
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onValue(maskCpfCnpj(e.target.value))}
    />
  );
}

export function UfInput({ value, onValue, ...rest }: Base) {
  return (
    <Input
      maxLength={2}
      autoCapitalize="characters"
      placeholder="SP"
      {...rest}
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onValue(maskUf(e.target.value))}
    />
  );
}

/** CEP com máscara; ao completar 8 dígitos busca o endereço (ViaCEP) e chama onAddress. */
export function CepInput({
  value,
  onValue,
  onAddress,
  ...rest
}: Base & { onAddress: (a: CepAddress) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "found" | "notfound">("idle");
  const last = useRef("");

  const handle = async (raw: string) => {
    const masked = maskCep(raw);
    onValue(masked);
    const d = onlyDigits(masked);
    if (d.length < 8) {
      setState("idle");
      last.current = "";
      return;
    }
    if (d === last.current) return;
    last.current = d;
    setState("loading");
    const addr = await lookupCep(d);
    if (last.current !== d) return; // o usuário mudou o CEP durante a busca
    if (addr) {
      onAddress(addr);
      setState("found");
    } else {
      setState("notfound");
    }
  };

  return (
    <div>
      <Input
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="00000-000"
        maxLength={9}
        {...rest}
        value={value}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => handle(e.target.value)}
      />
      {state === "loading" && <p className="mt-1 text-xs text-gray-500">Buscando endereço…</p>}
      {state === "found" && <p className="mt-1 text-xs text-green-700">Endereço preenchido. Confira e informe o número.</p>}
      {state === "notfound" && <p className="mt-1 text-xs text-amber-700">CEP não encontrado ou serviço indisponível. Preencha o endereço manualmente.</p>}
    </div>
  );
}
