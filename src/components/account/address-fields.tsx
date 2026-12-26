// src/components/account/address-fields.tsx
"use client";

import type { Dispatch, SetStateAction } from "react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/modal";
import { CepInput, UfInput } from "@/components/ui/masked-inputs";

export interface AddressValue {
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
}

export const emptyAddressValue: AddressValue = { street: "", number: "", complement: "", neighborhood: "", city: "", state: "", zipCode: "" };

/**
 * Campos de endereço (CEP preenche rua, bairro, cidade e UF). Usado no carrinho e em Minha conta > Endereços.
 * onChange recebe o setState do pai: as atualizações são funcionais porque a busca do CEP termina depois da digitação.
 */
export function AddressFields({ value, onChange }: { value: AddressValue; onChange: Dispatch<SetStateAction<AddressValue>> }) {
  const set = (k: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    onChange((a) => ({ ...a, [k]: v }));
  };
  return (
    <>
      <Field label="CEP">
        <CepInput
          required
          minLength={9}
          value={value.zipCode}
          onValue={(v) => onChange((a) => ({ ...a, zipCode: v }))}
          onAddress={(x) =>
            onChange((a) => ({
              ...a,
              street: x.street || a.street,
              neighborhood: x.neighborhood || a.neighborhood,
              city: x.city || a.city,
              state: x.state || a.state,
            }))
          }
        />
      </Field>
      <Field label="Rua">
        <Input required minLength={2} value={value.street} onChange={set("street")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Número">
          <Input required value={value.number} onChange={set("number")} />
        </Field>
        <Field label="Complemento">
          <Input value={value.complement} onChange={set("complement")} />
        </Field>
      </div>
      <Field label="Bairro">
        <Input required minLength={2} value={value.neighborhood} onChange={set("neighborhood")} />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <Field label="Cidade">
            <Input required minLength={2} value={value.city} onChange={set("city")} />
          </Field>
        </div>
        <Field label="UF">
          <UfInput required minLength={2} value={value.state} onValue={(v) => onChange((a) => ({ ...a, state: v }))} />
        </Field>
      </div>
    </>
  );
}
