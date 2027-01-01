import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AUTH_PASSWORD_POLICY } from "@/config/auth";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { commercialAccountErrorText } from "@/pages/commercial/commercial-account-error-text";
import {
  changeTonecosPassword,
  updateMyTonecosDeliveryAddress,
  updateMyTonecosProfile,
  type TonecosDeliveryAddress,
} from "@/services/customer/tonecos-account-service";
import { Block, LoadError } from "./parts";

const STATES =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(
    " ",
  );
const EMPTY: TonecosDeliveryAddress = {
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
  zipCode: "",
  country: "BR",
};
type Status = { ok: boolean; text: string } | null;

function useSave() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy) return false;
    setBusy(true);
    setStatus(null);
    try {
      await action();
      setStatus({ ok: true, text: done });
      return true;
    } catch (reason) {
      setStatus({ ok: false, text: commercialAccountErrorText(reason) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, status, setStatus, run };
}

const Message = ({ status }: { status: Status }) =>
  status && (
    <p
      className={status.ok ? "hr-ok" : "hr-error"}
      role={status.ok ? "status" : "alert"}
    >
      {status.text}
    </p>
  );

export function ProfilePanel({ data }: { data: AccountData }) {
  const { profile } = data;
  if (profile.isError)
    return (
      <LoadError what="Seu cadastro" retry={() => void profile.refetch()} />
    );
  if (!profile.data)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando cadastro"
      />
    );
  return <Forms key={profile.data.id} data={data} />;
}

function Forms({ data }: { data: AccountData }) {
  const saved = data.profile.data!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const contact = useSave();
  const delivery = useSave();
  const secret = useSave();
  const [name, setName] = useState(saved.full_name ?? "");
  const [phone, setPhone] = useState(saved.phone ?? "");
  const [address, setAddress] = useState<TonecosDeliveryAddress>(() => ({
    ...EMPTY,
    ...(saved.delivery_address &&
    typeof saved.delivery_address === "object" &&
    !Array.isArray(saved.delivery_address)
      ? (saved.delivery_address as Partial<TonecosDeliveryAddress>)
      : {}),
  }));
  const [current, setCurrent] = useState("");
  const [fresh, setFresh] = useState("");
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["quote-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["collector-session"] }),
    ]);
  const field = (
    key: keyof TonecosDeliveryAddress,
    label: string,
    extra: object = {},
  ) => (
    <label data-field={key}>
      {label}
      <input
        value={address[key] ?? ""}
        required={key !== "complement"}
        maxLength={120}
        onChange={(event) =>
          setAddress((now) => ({ ...now, [key]: event.target.value }))
        }
        {...extra}
      />
    </label>
  );

  return (
    <div className="ac-forms">
      <Block title="Endereço de entrega">
        <form
          className="hr-panel ac-flat"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void delivery.run(async () => {
              await updateMyTonecosDeliveryAddress({
                ...address,
                zipCode: address.zipCode.replace(/\D/g, ""),
              });
              await refresh();
            }, "Endereço salvo.");
          }}
        >
          <div className="ac-address">
            {field("zipCode", "CEP", {
              inputMode: "numeric",
              autoComplete: "postal-code",
              pattern: "[0-9]{5}-?[0-9]{3}",
              title: "8 números",
            })}
            {field("street", "Rua", { autoComplete: "address-line1" })}
            {field("number", "Número", { maxLength: 20 })}
            {field("complement", "Complemento")}
            {field("neighborhood", "Bairro")}
            {field("city", "Cidade", { autoComplete: "address-level2" })}
            <label data-field="state">
              Estado
              <select
                required
                value={address.state}
                onChange={(event) =>
                  setAddress((now) => ({ ...now, state: event.target.value }))
                }
              >
                <option value="" disabled>
                  Escolha
                </option>
                {STATES.map((state) => (
                  <option key={state}>{state}</option>
                ))}
              </select>
            </label>
          </div>
          <Message status={delivery.status} />
          <button type="submit" className="hr-button" disabled={delivery.busy}>
            {delivery.busy ? "Salvando…" : "Salvar endereço"}
          </button>
        </form>
      </Block>

      <Block title="Contato">
        <form
          className="hr-panel ac-flat"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void contact.run(async () => {
              await updateMyTonecosProfile({ fullName: name, phone });
              await refresh();
            }, "Contato salvo.");
          }}
        >
          <label>
            Nome
            <input
              required
              maxLength={160}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Telefone com DDD
            <input
              type="tel"
              maxLength={40}
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
          <p className="hr-note">E-mail da conta: {saved.email}</p>
          <Message status={contact.status} />
          <button type="submit" className="hr-button" disabled={contact.busy}>
            {contact.busy ? "Salvando…" : "Salvar contato"}
          </button>
        </form>
      </Block>

      <Block title="Senha">
        <form
          className="hr-panel ac-flat"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (data.example) {
              secret.setStatus({
                ok: false,
                text: "Na prévia local a senha não pode ser trocada.",
              });
              return;
            }
            void secret
              .run(
                () =>
                  changeTonecosPassword({
                    currentPassword: current,
                    newPassword: fresh,
                  }),
                "Senha trocada.",
              )
              .then((changed) => {
                if (!changed) return;
                queryClient.clear();
                navigate(`${PUBLIC_ROUTES.homeRankAccess}?modo=entrar`);
              });
          }}
        >
          <label>
            Senha atual
            <input
              required
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
            />
          </label>
          <label>
            Senha nova
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={AUTH_PASSWORD_POLICY.minimumLength}
              value={fresh}
              onChange={(event) => setFresh(event.target.value)}
            />
          </label>
          <p className="hr-note">
            Mínimo de {AUTH_PASSWORD_POLICY.minimumLength} caracteres, com
            maiúscula, minúscula, número e símbolo. Você vai entrar de novo
            depois da troca.
          </p>
          <Message status={secret.status} />
          <button type="submit" className="hr-button" disabled={secret.busy}>
            {secret.busy ? "Trocando…" : "Trocar senha"}
          </button>
        </form>
      </Block>
    </div>
  );
}
