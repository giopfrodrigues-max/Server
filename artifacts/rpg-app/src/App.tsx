import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Sessao from "@/pages/Sessao";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
    mutations: { retry: 0 },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/sessao/:sessionId" component={Sessao} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Router />
      </WouterRouter>
      <Toaster
        theme="dark"
        toastOptions={{
          style: {
            background: "hsl(222 22% 11%)",
            border: "1px solid hsl(38 22% 20%)",
            color: "hsl(40 30% 88%)",
          },
        }}
      />
    </QueryClientProvider>
  );
}

export default App;
