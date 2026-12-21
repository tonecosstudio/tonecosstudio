import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  deleteProfilePaymentMethod,
  getActiveSubscription,
  listProfilePaymentMethods,
  setDefaultProfilePaymentMethod,
} from "@/services/customer/profile-sections-service";

export function useProfilePaymentMethods(userId: string) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const paymentMethodsQuery = useQuery({
    queryKey: ["payment-methods", userId],
    enabled: Boolean(userId),
    queryFn: () => listProfilePaymentMethods(userId),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProfilePaymentMethod,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payment-methods"] });
      toast({ title: "Metodo de pagamento removido" });
    },
    onError: () => {
      toast({ title: "Erro ao remover", variant: "destructive" });
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: setDefaultProfilePaymentMethod,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payment-methods"] });
      toast({ title: "Metodo padrao atualizado" });
    },
    onError: () => {
      toast({ title: "Erro ao atualizar", variant: "destructive" });
    },
  });

  return {
    methods: paymentMethodsQuery.data ?? [],
    isLoading: paymentMethodsQuery.isLoading,
    deletePaymentMethod: deleteMutation.mutate,
    setDefaultPaymentMethod: setDefaultMutation.mutate,
    isDeleting: deleteMutation.isPending,
    isSettingDefault: setDefaultMutation.isPending,
  };
}

export function useActiveProfileSubscription(userId: string) {
  return useQuery({
    queryKey: ["user-subscription", userId],
    enabled: Boolean(userId),
    queryFn: () => getActiveSubscription(userId),
  });
}
