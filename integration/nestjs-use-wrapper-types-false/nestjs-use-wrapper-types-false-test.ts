import { Controller, INestMicroservice, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ClientGrpcProxy, ClientProxyFactory, MicroserviceOptions, Transport } from "@nestjs/microservices";
import { createServer } from "net";
import { join } from "path";
import { firstValueFrom } from "rxjs";
import { StringValue } from "./google/protobuf/wrappers";
import {
  Hero,
  HERO_PACKAGE_NAME,
  HERO_SERVICE_NAME,
  HeroServiceClient,
  HeroServiceController,
  HeroServiceControllerMethods,
} from "./hero";

const hero: Hero = {
  id: 1,
  name: { value: "Stephenh" },
  retired: { value: false },
  aliases: [{ value: "Steve" }, { value: "" }],
  scores: { speed: { value: 7 } },
};

@Controller()
@HeroServiceControllerMethods()
class HeroController implements HeroServiceController {
  readonly received: Hero[] = [];

  findByName(request: StringValue): Hero {
    return { ...hero, name: request };
  }

  updateHero(request: Hero): Hero {
    this.received.push(request);
    return request;
  }
}

@Module({ controllers: [HeroController] })
class AppModule {}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

describe("nestjs-use-wrapper-types-false", () => {
  let app: INestMicroservice;
  let client: ClientGrpcProxy;
  let heroService: HeroServiceClient;

  beforeAll(async () => {
    const options = {
      transport: Transport.GRPC as const,
      options: {
        url: `127.0.0.1:${await freePort()}`,
        package: HERO_PACKAGE_NAME,
        protoPath: join(__dirname, "hero.proto"),
      },
    };
    app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, options);
    await app.listen();
    client = ClientProxyFactory.create(options) as ClientGrpcProxy;
    heroService = client.getService<HeroServiceClient>(HERO_SERVICE_NAME);
  });

  afterAll(async () => {
    client.close();
    await app.close();
  });

  it("sends and receives wrapper fields as messages", async () => {
    expect(await firstValueFrom(heroService.updateHero(hero))).toEqual(hero);
    expect(app.get(HeroController).received).toEqual([hero]);
  });

  it("takes a wrapper type as the request", async () => {
    expect(await firstValueFrom(heroService.findByName({ value: "Bob" }))).toEqual({ ...hero, name: { value: "Bob" } });
  });
});
