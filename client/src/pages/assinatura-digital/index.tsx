import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  PenLine,
  Send,
  RefreshCw,
  Trash2,
  ExternalLink,
  Plus,
  Minus,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  FileText,
  Download,
  MailCheck,
  Users,
} from "lucide-react";

interface AutentiqueDocument {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  signatures_count: number;
  signed_count: number;
  rejected_count: number;
  computedStatus: "pendente" | "parcialmente_assinado" | "assinado" | "recusado";
  signatures: {
    public_id: string;
    name: string | null;
    email: string;
    link?: { short_link: string };
    signed?: { created_at: string } | null;
    viewed?: { created_at: string } | null;
    rejected?: { created_at: string; reason?: string } | null;
  }[];
  files: {
    original?: string;
    signed?: string;
  };
}

interface Contract {
  id: string;
  contractNumber: string;
  title: string;
  driverId?: string | null;
  driver?: { id: string; name: string; email?: string | null } | null;
  autentiqueDocId?: string;
  autentiqueStatus?: string;
  autentiqueSignedUrl?: string;
}

interface SignerInput {
  name: string;
  email: string;
  action: string;
}

interface DriverOption {
  id: string;
  name: string;
  email?: string | null;
  cpf?: string;
}

interface DriverSigner {
  driverId: string;
  action: string;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    pendente: { label: "Pendente", className: "bg-amber-500/20 text-amber-700 dark:text-amber-400" },
    parcialmente_assinado: { label: "Parcial", className: "bg-blue-500/20 text-blue-700 dark:text-blue-400" },
    assinado: { label: "Assinado", className: "bg-green-500/20 text-green-700 dark:text-green-400" },
    recusado: { label: "Recusado", className: "bg-red-500/20 text-red-700 dark:text-red-400" },
  };
  const s = map[status] || { label: status, className: "bg-muted text-muted-foreground" };
  return <Badge className={s.className}>{s.label}</Badge>;
}

function StatusIcon({ status }: { status: string }) {
  if (status === "assinado") return <CheckCircle2 className="h-4 w-4 text-green-500" />;
  if (status === "recusado") return <XCircle className="h-4 w-4 text-red-500" />;
  if (status === "parcialmente_assinado") return <AlertCircle className="h-4 w-4 text-blue-500" />;
  return <Clock className="h-4 w-4 text-amber-500" />;
}

function SignerStatusIcon({ sig }: { sig: AutentiqueDocument["signatures"][0] }) {
  if (sig.rejected) return <XCircle className="h-4 w-4 text-red-500" />;
  if (sig.signed) return <CheckCircle2 className="h-4 w-4 text-green-500" />;
  if (sig.viewed) return <AlertCircle className="h-4 w-4 text-blue-500" />;
  return <Clock className="h-4 w-4 text-amber-500" />;
}

function SendDialog({
  open,
  onClose,
  contractId,
  contractLabel,
  type,
  initialDriverId,
}: {
  open: boolean;
  onClose: () => void;
  contractId: string;
  contractLabel: string;
  type: "contract" | "freight";
  initialDriverId?: string;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [driverSigners, setDriverSigners] = useState<DriverSigner[]>([
    { driverId: initialDriverId || "", action: "SIGN" },
  ]);
  const [message, setMessage] = useState("Por favor, assine este documento.");

  const { data: driversData } = useQuery<DriverOption[]>({
    queryKey: ["/api/drivers"],
  });
  const drivers: DriverOption[] = driversData || [];

  useEffect(() => {
    if (open) {
      setDriverSigners([{ driverId: initialDriverId || "", action: "SIGN" }]);
      setMessage("Por favor, assine este documento.");
    }
  }, [open]);

  const addSigner = () =>
    setDriverSigners([...driverSigners, { driverId: "", action: "SIGN" }]);
  const removeSigner = (i: number) =>
    setDriverSigners(driverSigners.filter((_, idx) => idx !== i));
  const updateDriverSigner = (i: number, field: keyof DriverSigner, val: string) =>
    setDriverSigners(driverSigners.map((s, idx) => (idx === i ? { ...s, [field]: val } : s)));

  const resolvedSigners: SignerInput[] = driverSigners
    .map((ds) => {
      const driver = drivers.find((d) => d.id === ds.driverId);
      if (!driver) return null;
      return { name: driver.name, email: driver.email || "", action: ds.action };
    })
    .filter(Boolean) as SignerInput[];

  const valid =
    driverSigners.length > 0 &&
    driverSigners.every((ds) => {
      const driver = drivers.find((d) => d.id === ds.driverId);
      return driver && driver.email;
    });

  // Primary driver = first signer with SIGN action, used to fill contract variables
  const primaryDriverId =
    driverSigners.find((ds) => ds.action === "SIGN" && ds.driverId)?.driverId ||
    driverSigners[0]?.driverId ||
    undefined;

  const mutation = useMutation({
    mutationFn: async () => {
      const endpoint =
        type === "contract"
          ? `/api/autentique/send-contract/${contractId}`
          : `/api/autentique/send-freight-contract/${contractId}`;
      return apiRequest("POST", endpoint, {
        signers: resolvedSigners,
        message,
        driverId: primaryDriverId,
      });
    },
    onSuccess: () => {
      toast({ title: "Documento enviado!", description: "O e-mail de assinatura foi enviado ao(s) motorista(s)." });
      queryClient.invalidateQueries({ queryKey: ["/api/autentique/documents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/contracts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/freight-contracts"] });
      onClose();
    },
    onError: (e: any) => {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    },
  });

  const selectedDriverIds = driverSigners.map((s) => s.driverId).filter(Boolean);
  const availableDrivers = (i: number) =>
    drivers.filter(
      (d) => !selectedDriverIds.includes(d.id) || driverSigners[i].driverId === d.id
    );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            Enviar para Assinatura
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">{contractLabel}</p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20 text-sm">
            <Users className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <span className="text-muted-foreground">
              Selecione motorista(s) cadastrado(s) na plataforma como signatário(s) do contrato.
            </span>
          </div>

          <div>
            <Label className="mb-2 block">Signatários</Label>
            {driverSigners.map((ds, i) => {
              const selectedDriver = drivers.find((d) => d.id === ds.driverId);
              return (
                <div key={i} className="border rounded-lg p-3 mb-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-muted-foreground">Signatário {i + 1}</span>
                    {driverSigners.length > 1 && (
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeSigner(i)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  <Select
                    value={ds.driverId}
                    onValueChange={(v) => updateDriverSigner(i, "driverId", v)}
                  >
                    <SelectTrigger data-testid={`select-signer-driver-${i}`}>
                      <SelectValue placeholder="Selecionar motorista..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableDrivers(i).length === 0 ? (
                        <SelectItem value="__none__" disabled>Nenhum motorista disponível</SelectItem>
                      ) : (
                        availableDrivers(i).map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                            {d.email ? ` · ${d.email}` : " · (sem e-mail)"}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {selectedDriver && !selectedDriver.email && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      Este motorista não possui e-mail cadastrado. Adicione um e-mail no cadastro do motorista antes de enviar.
                    </p>
                  )}
                  {selectedDriver && selectedDriver.email && (
                    <p className="text-xs text-muted-foreground">E-mail: {selectedDriver.email}</p>
                  )}
                  <Select value={ds.action} onValueChange={(v) => updateDriverSigner(i, "action", v)}>
                    <SelectTrigger data-testid={`select-signer-action-${i}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SIGN">Assinar</SelectItem>
                      <SelectItem value="APPROVE">Aprovar</SelectItem>
                      <SelectItem value="WITNESS">Testemunha</SelectItem>
                      <SelectItem value="PARTY">Parte</SelectItem>
                      <SelectItem value="INTERVENER">Interveniente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={addSigner}
              disabled={drivers.length === 0 || selectedDriverIds.filter(Boolean).length >= drivers.length}
              data-testid="button-add-signer"
            >
              <Plus className="h-4 w-4 mr-2" />
              Adicionar motorista
            </Button>
            {drivers.length === 0 && (
              <p className="text-xs text-muted-foreground text-center mt-1">
                Nenhum motorista cadastrado na plataforma.
              </p>
            )}
          </div>

          <div>
            <Label className="mb-2 block">Mensagem (opcional)</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              data-testid="textarea-message"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!valid || mutation.isPending}
            data-testid="button-send-document"
          >
            {mutation.isPending ? "Enviando..." : "Enviar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DocumentRow({ doc, onDelete, onResend, onSync }: {
  doc: AutentiqueDocument;
  onDelete: (id: string) => void;
  onResend: (id: string) => void;
  onSync: (id: string) => void;
}) {
  const statusColors: Record<string, string> = {
    assinado: "bg-green-500",
    pendente: "bg-amber-500",
    parcialmente_assinado: "bg-blue-500",
    recusado: "bg-red-500",
  };
  const bar = statusColors[doc.computedStatus] || "bg-muted-foreground";

  return (
    <div className="flex items-stretch gap-0 group hover:bg-muted/40 transition-colors">
      {/* Status bar */}
      <div className={`w-1 shrink-0 ${bar}`} />

      {/* Main content */}
      <div className="flex flex-1 items-center gap-4 px-4 py-3 min-w-0">
        {/* Icon */}
        <div className="shrink-0">
          <StatusIcon status={doc.computedStatus} />
        </div>

        {/* Name + meta */}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate" data-testid={`text-doc-name-${doc.id}`}>{doc.name}</p>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs text-muted-foreground">
              {new Date(doc.created_at).toLocaleDateString("pt-BR")}
            </span>
            <span className="text-xs text-muted-foreground">
              {doc.signed_count}/{doc.signatures_count} assinatura(s)
            </span>
          </div>
          {/* Signers inline */}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
            {doc.signatures.map((sig, i) => (
              <div key={sig.public_id || i} className="flex items-center gap-1 text-xs">
                <SignerStatusIcon sig={sig} />
                <span className="font-medium text-foreground">{sig.name || sig.email}</span>
                {sig.rejected && <span className="text-red-500">(Recusado)</span>}
                {sig.signed && (
                  <span className="text-green-600">
                    · Assinado {new Date(sig.signed.created_at).toLocaleDateString("pt-BR")}
                  </span>
                )}
                {!sig.signed && !sig.rejected && sig.viewed && (
                  <span className="text-blue-500">· Visualizado</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Status badge */}
        <div className="shrink-0 hidden sm:block">
          <StatusBadge status={doc.computedStatus} />
        </div>

        {/* Actions */}
        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={() => onSync(doc.id)}
            title="Sincronizar status"
            data-testid={`button-sync-${doc.id}`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          {doc.computedStatus !== "assinado" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={() => onResend(doc.id)}
              title="Reenviar lembretes por e-mail"
              data-testid={`button-resend-${doc.id}`}
            >
              <MailCheck className="h-3.5 w-3.5" />
            </Button>
          )}
          {doc.files?.original && (
            <a href={doc.files.original} target="_blank" rel="noopener noreferrer">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Ver documento original"
                data-testid={`button-original-${doc.id}`}
              >
                <FileText className="h-3.5 w-3.5" />
              </Button>
            </a>
          )}
          {doc.files?.signed && (
            <a href={doc.files.signed} target="_blank" rel="noopener noreferrer">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-green-600 hover:text-green-700"
                title="Baixar documento assinado"
                data-testid={`button-signed-${doc.id}`}
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
            </a>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-red-500"
            onClick={() => onDelete(doc.id)}
            title="Excluir documento"
            data-testid={`button-delete-${doc.id}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function ContractPickerDialog({
  open,
  onClose,
  contracts,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  contracts: Contract[];
  onSelect: (c: Contract) => void;
}) {
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) setSearch("");
  }, [open]);

  const filtered = contracts.filter(
    (c) =>
      c.contractNumber.toLowerCase().includes(search.toLowerCase()) ||
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      (c.driver?.name || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            Selecionar Contrato para Envio
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            placeholder="Buscar por número, título ou motorista..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-contract-picker-search"
            autoFocus
          />
          <div className="max-h-80 overflow-y-auto space-y-1 pr-1">
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Nenhum contrato encontrado</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  className="w-full text-left rounded-lg border px-3 py-2.5 hover:bg-muted transition-colors flex items-start justify-between gap-2"
                  onClick={() => { onSelect(c); onClose(); }}
                  data-testid={`picker-contract-${c.id}`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{c.contractNumber} — {c.title}</p>
                    {c.driver && (
                      <p className="text-xs text-primary flex items-center gap-1 mt-0.5">
                        <Users className="h-3 w-3 shrink-0" />
                        {c.driver.name}
                        {c.driver.email && <span className="text-muted-foreground">· {c.driver.email}</span>}
                      </p>
                    )}
                  </div>
                  {c.autentiqueDocId && (
                    <Badge className="shrink-0 text-xs bg-green-500/20 text-green-700 dark:text-green-400">
                      Enviado
                    </Badge>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AssinaturaDigitalPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState<{ id: string; label: string; type: "contract" | "freight"; initialDriverId?: string } | null>(null);
  const [contractPickerOpen, setContractPickerOpen] = useState(false);

  const { data: docsData, isLoading: docsLoading } = useQuery<{ total: number; data: AutentiqueDocument[] }>({
    queryKey: ["/api/autentique/documents"],
  });

  const { data: contractsData } = useQuery<Contract[]>({
    queryKey: ["/api/contracts"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (docId: string) => apiRequest("DELETE", `/api/autentique/documents/${docId}`),
    onSuccess: () => {
      toast({ title: "Documento excluído" });
      queryClient.invalidateQueries({ queryKey: ["/api/autentique/documents"] });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const resendMutation = useMutation({
    mutationFn: async (docId: string) => apiRequest("POST", `/api/autentique/resend/${docId}`),
    onSuccess: () => toast({ title: "E-mails reenviados com sucesso" }),
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const syncMutation = useMutation({
    mutationFn: async (docId: string) => apiRequest("POST", `/api/autentique/sync/${docId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/autentique/documents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/contracts"] });
      toast({ title: "Status sincronizado" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const docs = docsData?.data || [];
  const contracts = contractsData || [];

  const pendingContracts = contracts.filter((c) => !c.autentiqueDocId);
  const sentContracts = contracts.filter((c) => c.autentiqueDocId);

  const openSendDialog = (id: string, label: string, type: "contract" | "freight", initialDriverId?: string) => {
    setSendTarget({ id, label, type, initialDriverId });
    setSendDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary/10 rounded-lg">
          <PenLine className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Assinatura Digital</h1>
          <p className="text-muted-foreground text-sm">Integração com Autentique — envie e monitore contratos para assinatura eletrônica</p>
        </div>
      </div>

      <Tabs defaultValue="documentos">
        <TabsList>
          <TabsTrigger value="documentos" data-testid="tab-documentos">
            Documentos ({docs.length})
          </TabsTrigger>
          <TabsTrigger value="contratos" data-testid="tab-contratos">
            Contratos de Motorista
          </TabsTrigger>
        </TabsList>

        {/* DOCUMENTS TAB */}
        <TabsContent value="documentos" className="mt-4">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-muted-foreground">
              {docsData?.total || 0} documento(s) no Autentique
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/autentique/documents"] })}
              data-testid="button-refresh-docs"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Atualizar
            </Button>
          </div>

          {docsLoading ? (
            <div className="text-center py-10 text-muted-foreground">Carregando...</div>
          ) : docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center border rounded-lg bg-muted/20">
              <FileText className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="font-medium text-sm">Nenhum documento encontrado</p>
              <p className="text-xs text-muted-foreground mt-1">Os documentos enviados ao Autentique aparecem aqui</p>
            </div>
          ) : (
            <div className="rounded-lg overflow-hidden border divide-y">
              {/* List header */}
              <div className="flex items-center gap-4 px-5 py-2 bg-muted/40 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                <div className="w-4 shrink-0" />
                <div className="flex-1">Documento</div>
                <div className="shrink-0 hidden sm:block w-24 text-center">Status</div>
                <div className="shrink-0 w-32 text-center">Ações</div>
              </div>
              {docs.map((doc) => (
                <DocumentRow
                  key={doc.id}
                  doc={doc}
                  onDelete={(id) => deleteMutation.mutate(id)}
                  onResend={(id) => resendMutation.mutate(id)}
                  onSync={(id) => syncMutation.mutate(id)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* DRIVER CONTRACTS TAB */}
        <TabsContent value="contratos" className="mt-4">
          {/* Action bar */}
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm text-muted-foreground">
              {contracts.length} contrato(s) de motorista · {pendingContracts.length} aguardando envio
            </p>
            <Button
              onClick={() => setContractPickerOpen(true)}
              data-testid="button-new-send-contract"
            >
              <Send className="h-4 w-4 mr-2" />
              Enviar Contrato
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Not sent yet */}
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                Aguardando envio ({pendingContracts.length})
              </h3>
              {pendingContracts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum contrato pendente</p>
              ) : (
                pendingContracts.map((c) => (
                  <Card key={c.id} className="mb-2">
                    <CardContent className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm" data-testid={`text-contract-number-${c.id}`}>{c.contractNumber}</p>
                        <p className="text-xs text-muted-foreground">{c.title}</p>
                        {c.driver && (
                          <p className="text-xs text-primary mt-0.5 flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {c.driver.name}
                            {c.driver.email && <span className="text-muted-foreground">· {c.driver.email}</span>}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => openSendDialog(c.id, `${c.contractNumber} — ${c.title}`, "contract", c.driver?.id)}
                        data-testid={`button-send-contract-${c.id}`}
                      >
                        <Send className="h-4 w-4 mr-2" />
                        Enviar
                      </Button>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* Already sent */}
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-500" />
                Enviados ({sentContracts.length})
              </h3>
              {sentContracts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum enviado ainda</p>
              ) : (
                sentContracts.map((c) => (
                  <Card key={c.id} className="mb-2">
                    <CardContent className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{c.contractNumber}</p>
                        <p className="text-xs text-muted-foreground">{c.title}</p>
                        {c.driver && (
                          <p className="text-xs text-primary mt-0.5 flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {c.driver.name}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {c.autentiqueStatus && <StatusBadge status={c.autentiqueStatus} />}
                        {c.autentiqueSignedUrl && (
                          <a href={c.autentiqueSignedUrl} target="_blank" rel="noopener noreferrer">
                            <Button size="sm" variant="outline" data-testid={`button-download-signed-${c.id}`}>
                              <Download className="h-4 w-4" />
                            </Button>
                          </a>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openSendDialog(c.id, `${c.contractNumber} — ${c.title}`, "contract", c.driver?.id)}
                          data-testid={`button-resend-contract-${c.id}`}
                        >
                          <Send className="h-3 w-3 mr-1" />
                          Reenviar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </TabsContent>

      </Tabs>

      <ContractPickerDialog
        open={contractPickerOpen}
        onClose={() => setContractPickerOpen(false)}
        contracts={contracts}
        onSelect={(c) => {
          openSendDialog(c.id, `${c.contractNumber} — ${c.title}`, "contract", c.driver?.id);
        }}
      />

      {sendTarget && (
        <SendDialog
          open={sendDialogOpen}
          onClose={() => { setSendDialogOpen(false); setSendTarget(null); }}
          contractId={sendTarget.id}
          contractLabel={sendTarget.label}
          type={sendTarget.type}
          initialDriverId={sendTarget.initialDriverId}
        />
      )}
    </div>
  );
}
