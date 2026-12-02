"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import { formatarDataHora } from "@/lib/datas";
import {
  buscarDocumentos,
  criarAtaDeReuniao,
  criarDocumento,
  criarPasta,
  definirComite,
  definirEdicaoAdmin,
  duplicarDocumento,
  definirFavorito,
  excluirDocumento,
  excluirPasta,
  listarLixeira,
  moverDocumento,
  moverPasta,
  renomearDocumento,
  renomearPasta,
  restaurar,
  type ItemDaLixeira,
  type ResultadoDeBusca,
} from "@/lib/documentos/servidor";
import { ehModelo } from "@/lib/documentos/tipos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHOU = "Algo deu errado. Tente de novo em alguns minutos.";
const INVALIDO = "Não deu para entender o pedido. Atualize a página e tente de novo.";

// Server Actions são endpoints públicos: cada uma confere sessão e papel de novo.
async function exigirOrg() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/documentos");
  if (!sessao.podeOrg) redirect("/comunidade");
  return { contaId: sessao.conta.id, souAdmin: sessao.souAdmin };
}

export type Retorno = { erro?: string; id?: string };

async function tentar(rotulo: string, fazer: () => Promise<Retorno>, revalidar = true): Promise<Retorno> {
  try {
    const r = await fazer();
    if (!r.erro && revalidar) revalidatePath("/org/documentos", "layout");
    return r;
  } catch (erro) {
    console.error(`Falha ao ${rotulo}:`, erro);
    return { erro: FALHOU };
  }
}

const idOuNulo = (v: unknown) => (v === null ? null : typeof v === "string" && UUID.test(v) ? v : undefined);

export async function criarPastaAction(nome: string, paiId: string | null): Promise<Retorno> {
  const quem = await exigirOrg();
  const pai = idOuNulo(paiId);
  if (typeof nome !== "string" || pai === undefined) return { erro: INVALIDO };
  return tentar("criar a pasta", () => criarPasta(nome, pai, quem));
}

export async function renomearPastaAction(id: string, nome: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || typeof nome !== "string") return { erro: INVALIDO };
  return tentar("renomear a pasta", () => renomearPasta(id, nome, quem));
}

export async function moverPastaAction(id: string, paiId: string | null, antesDeId: string | null): Promise<Retorno> {
  const quem = await exigirOrg();
  const pai = idOuNulo(paiId);
  const antes = idOuNulo(antesDeId);
  if (!UUID.test(id) || pai === undefined || antes === undefined) return { erro: INVALIDO };
  return tentar("mover a pasta", () => moverPasta(id, pai, antes, quem));
}

export async function definirComiteAction(id: string, comite: string | null): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || (comite !== null && (typeof comite !== "string" || comite.length > 60))) return { erro: INVALIDO };
  return tentar("restringir a pasta", () => definirComite(id, comite, quem));
}

export async function definirEdicaoAdminAction(id: string, ligado: boolean): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || typeof ligado !== "boolean") return { erro: INVALIDO };
  return tentar("mudar quem edita a pasta", () => definirEdicaoAdmin(id, ligado, quem));
}

export async function duplicarDocumentoAction(id: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id)) return { erro: INVALIDO };
  return tentar("duplicar o documento", async () => duplicarDocumento(id, quem));
}

export async function excluirPastaAction(id: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id)) return { erro: INVALIDO };
  return tentar("excluir a pasta", () => excluirPasta(id, quem));
}

export async function criarDocumentoAction(modelo: string, pastaId: string | null): Promise<Retorno> {
  const quem = await exigirOrg();
  const pasta = idOuNulo(pastaId);
  if (!ehModelo(modelo) || pasta === undefined) return { erro: INVALIDO };
  return tentar("criar o documento", async () => criarDocumento(modelo, pasta, quem));
}

export async function renomearDocumentoAction(id: string, titulo: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || typeof titulo !== "string") return { erro: INVALIDO };
  return tentar("renomear o documento", () => renomearDocumento(id, titulo, quem));
}

export async function moverDocumentoAction(id: string, pastaId: string | null): Promise<Retorno> {
  const quem = await exigirOrg();
  const pasta = idOuNulo(pastaId);
  if (!UUID.test(id) || pasta === undefined) return { erro: INVALIDO };
  return tentar("mover o documento", () => moverDocumento(id, pasta, quem));
}

export async function excluirDocumentoAction(id: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id)) return { erro: INVALIDO };
  return tentar("excluir o documento", () => excluirDocumento(id, quem));
}

export async function favoritarAction(id: string, ligado: boolean): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || typeof ligado !== "boolean") return { erro: INVALIDO };
  return tentar("favoritar", () => definirFavorito(id, ligado, quem));
}

export async function buscarDocumentosAction(texto: string): Promise<{ itens: ResultadoDeBusca[] } | { erro: string }> {
  const quem = await exigirOrg();
  if (typeof texto !== "string" || texto.length > 200) return { erro: INVALIDO };
  try {
    return { itens: await buscarDocumentos(texto, quem) };
  } catch (erro) {
    console.error("Falha na busca de documentos:", erro);
    return { erro: "Não deu para buscar. Tente de novo." };
  }
}

export async function listarLixeiraDocumentosAction(): Promise<{ itens: (ItemDaLixeira & { quando: string })[] } | { erro: string }> {
  const quem = await exigirOrg();
  try {
    return { itens: (await listarLixeira(quem)).map((i) => ({ ...i, quando: formatarDataHora(i.excluidoEm) })) };
  } catch (erro) {
    console.error("Falha ao abrir a lixeira de documentos:", erro);
    return { erro: "Não deu para abrir a lixeira." };
  }
}

export async function restaurarDocumentosAction(tipo: "pasta" | "documento", id: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || (tipo !== "pasta" && tipo !== "documento")) return { erro: INVALIDO };
  return tentar("restaurar", async () => restaurar(tipo, id, quem));
}

export async function criarAtaAction(reuniaoId: string): Promise<Retorno> {
  const quem = await exigirOrg();
  if (!UUID.test(reuniaoId)) return { erro: INVALIDO };
  return tentar("criar a ata", async () => {
    const r = await criarAtaDeReuniao(reuniaoId, quem);
    revalidatePath("/org/reunioes", "layout");
    return r;
  });
}
