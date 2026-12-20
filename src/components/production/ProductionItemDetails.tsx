import { useState } from "react";
import { AlertCircle, Calendar, Clock, Package, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { getProductionStageLabel } from "@/config/production-stages";
import type { Priority, ProductionQueueItem } from "@/types/production";
import { ProductionHistoryModal } from "./ProductionHistoryModal";

interface ProductionItemDetailsProps {
  item: ProductionQueueItem | null;
}

const PRIORITY_CLASSES: Record<Priority, string> = {
  critical: "bg-red-500",
  high: "bg-orange-500",
  normal: "bg-blue-500",
  low: "bg-green-500",
};

export function ProductionItemDetails({ item }: ProductionItemDetailsProps) {
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  if (!item) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        Selecione um item para ver os detalhes
      </div>
    );
  }

  const isBlocked = item.productionStatus === "on_hold";

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-start justify-between mb-2">
          <h2 className="text-2xl font-bold">{item.customerName}</h2>
          <Badge className={PRIORITY_CLASSES[item.priority]}>{item.priority}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{item.collectionName}</p>
      </div>

      <Separator />

      <div className="space-y-3">
        <h3 className="font-semibold">Status</h3>
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">{getProductionStageLabel(item.currentStage)}</span>
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <h3 className="font-semibold">Prazos</h3>
        <div className="space-y-2">
          {item.estimatedCompletionDate ? (
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">
                Conclusao estimada: {formatDate(item.estimatedCompletionDate)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Conclusao estimada nao definida</span>
            </div>
          )}

          {item.scheduledProductionDate && (
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">
                Producao agendada: {formatDate(item.scheduledProductionDate)}
              </span>
            </div>
          )}
        </div>
      </div>

      <Separator />

      {item.assignedTo && (
        <>
          <div className="space-y-3">
            <h3 className="font-semibold">Atribuido a</h3>
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{item.assignedToName || "Nao atribuido"}</span>
            </div>
          </div>
          <Separator />
        </>
      )}

      {item.productionNotes && (
        <>
          <div className="space-y-3">
            <h3 className="font-semibold">Notas de Producao</h3>
            <p className="text-sm text-muted-foreground">{item.productionNotes}</p>
          </div>
          <Separator />
        </>
      )}

      {isBlocked && (
        <>
          <div className="space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-red-600">
              <AlertCircle className="h-4 w-4" />
              Item Bloqueado
            </h3>
            {item.productionNotes && (
              <p className="text-sm text-muted-foreground">{item.productionNotes}</p>
            )}
          </div>
          <Separator />
        </>
      )}

      <div className="space-y-2">
        <Button className="w-full" variant="outline" onClick={() => setShowHistoryModal(true)}>
          Ver Historico
        </Button>
      </div>

      <ProductionHistoryModal
        isOpen={showHistoryModal}
        onOpenChange={setShowHistoryModal}
        productionQueueId={item.id}
      />
    </div>
  );
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("pt-BR");
}
