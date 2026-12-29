---
title: "[Unreal] 서버 권한과 RPC 설계 (Server, Client, NetMulticast)"
description: Unreal Engine 5.8 공식 문서를 기준으로 RPC가 호출 위치와 소유권에 따라 어디서 실행되는지, 서버가 요청을 어떻게 검증하고 결과를 어떻게 알릴지 정리합니다.
pubDate: 2026-12-29
category: game
subcategory: unreal-engine
tags: [Unreal, RPC, 서버-권한, 멀티플레이어, 네트워크-복제]
topicKey: unreal-server-authority-rpc
version: "Unreal Engine 5.8"
sources:
  - title: Remote Procedure Calls in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Networking Overview for Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-overview-for-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Actor Owner and Owning Connection in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-owner-and-owning-connection-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Actor Role and Remote Role in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-role-and-remote-role-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Replicate Actor Properties in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/replicate-actor-properties-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Replicated Object Execution Order in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/replicated-object-execution-order-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Multiplayer Programming Quick Start for Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start-for-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: UFunctions in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/ufunctions-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: Using Network Emulation in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-network-emulation-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
  - title: RPCs
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/rpcs?application_version=4.27
    publisher: Epic Games
    version: "Unreal Engine 4.27"
    checkedAt: 2026-12-29
  - title: Multiplayer Programming Quick Start
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start?application_version=4.27
    publisher: Epic Games
    version: "Unreal Engine 4.27"
    checkedAt: 2026-12-29
---

## 1. 개요

> **한 줄 요약:** 클라이언트는 Server RPC로 요청만 보내고, 서버가 검증해 상태를 바꾸고, 결과는 복제 속성으로 알립니다. Client와 NetMulticast RPC는 개인 알림과 짧은 연출에 씁니다.

Unreal의 네트워크 게임에서는 [서버가 유일한 기준 상태를 가집니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-overview-for-unreal-engine?application_version=5.8). 클라이언트는 서버가 보낸 정보로 화면을 비슷하게 재현할 뿐입니다. 그래서 RPC를 설계할 때는 "어떤 함수를 원격으로 부를까"보다 "누가 결정하고, 누가 결과를 알아야 하나"를 먼저 정합니다.

이 글에서는 상자에서 금화를 꺼내는 기능을 예로 듭니다.

| 전달할 내용 | 수단 | 예 |
| --- | --- | --- |
| 클라이언트의 요청 | Server RPC | 금화 5개를 꺼내고 싶음 |
| 계속 유지되는 상태 | `ReplicatedUsing` 속성 | 상자에 남은 금화 |
| 소유자 한 명에게 보낼 알림 | Client RPC | 꺼내기 실패 |
| 놓쳐도 되는 짧은 연출 | NetMulticast RPC | 금화 소리 |

```text
클라이언트 입력
  -> Server RPC (요청)
  -> 서버
       -> 형식 검증 실패: 연결 종료
       -> 요청 간격 미달: 무시
       -> 상자 없음, 거리나 잔량 부족: Client RPC로 요청한 사람에게 알림
       -> 성공: 상태 변경
            -> 복제 속성: 관련된 클라이언트의 화면 갱신
            -> NetMulticast RPC: 소리
```

## 2. 호출 위치별 실행 대상

RPC가 실행되는 곳은 종류만으로 정해지지 않습니다. 호출한 컴퓨터와 액터를 소유한 연결도 함께 봅니다. 다음은 5.8 문서의 [RPC 실행 표](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8#matrix-of-rpc-execution)를 줄인 것입니다. "자신"은 RPC를 호출한 클라이언트이고, "남의 소유"에는 다른 클라이언트와 서버가 모두 들어갑니다.

| 호출한 곳과 소유 연결 | Server | Client | NetMulticast |
| --- | --- | --- | --- |
| 서버, 클라이언트 소유 | 서버 | 소유자 | 서버, 관련 클라이언트 |
| 서버, 서버 소유 또는 없음 | 서버 | 서버 | 서버, 관련 클라이언트 |
| 클라이언트, 자기 소유 | 서버 | 자신 | 자신 |
| 클라이언트, 남의 소유 또는 없음 | **버려짐** | 자신 | 자신 |

표에서 특히 볼 곳은 세 가지입니다.

- 클라이언트가 소유하지 않은 액터의 Server RPC를 부르면 서버에 도착하지 않습니다.
- 클라이언트가 NetMulticast를 불러도 다른 사람에게 퍼지지 않고 자기 컴퓨터에서만 실행됩니다.
- 소유 연결이 없는 액터에서 서버가 Client RPC를 부르면 클라이언트가 아니라 서버에서 실행됩니다.

NetMulticast의 대상은 접속한 전원이 아니라 [그 액터가 관련 있다고 판정된 클라이언트](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8#types-of-rpc)입니다. 5.8 문서에는 연결의 반대편에서만 실행되는 `Remote` RPC도 있지만, 이 글에서는 자주 쓰는 세 종류만 다룹니다.

## 3. Server RPC는 소유한 액터에 두기

맵에 놓인 상자는 보통 어떤 플레이어의 소유도 아닙니다. 상자에 Server RPC를 만들고 클라이언트에서 부르면 위 표의 마지막 줄에 해당해 버려집니다.

반면 플레이어가 조종하는 Pawn은 [PlayerController가 소유하고, 그 컨트롤러의 연결이 소유 연결](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-owner-and-owning-connection-in-unreal-engine?application_version=5.8)이 됩니다. 따라서 요청 RPC는 캐릭터나 PlayerController에 두고 대상 상자를 인자로 넘깁니다.

소유권과 역할(Role)은 [서로 다른 개념](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-role-and-remote-role-in-unreal-engine?application_version=5.8)입니다. 소유 연결은 RPC를 어디로 보낼지 정하고, `ROLE_Authority`는 상태를 바꿀 권한이 있는지 알려 줍니다. 복제하지 않는 액터는 클라이언트에서도 `ROLE_Authority`일 수 있으므로, 이 값이 항상 "여기는 서버"라는 뜻은 아닙니다.

## 4. 요청, 검증, 결과로 나눈 코드

### 상자: 상태와 연출

> **주의:** 이 코드는 Unreal에서 컴파일하지 않았습니다.

```cpp
// CoinChest.h
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "CoinChest.generated.h"

class USoundBase;
class UStaticMeshComponent;

UCLASS()
class ACoinChest : public AActor
{
    GENERATED_BODY()

public:
    ACoinChest();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    // 서버에서만 성공합니다. 개수가 1 미만이거나 금화가 부족하면 false를 돌려줍니다.
    bool TakeCoins(int32 Count);

private:
    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> CoinMesh;

    UPROPERTY(EditDefaultsOnly)
    TObjectPtr<USoundBase> TakeSound;

    UPROPERTY(ReplicatedUsing = OnRep_Coins)
    int32 Coins = 15;

    UFUNCTION()
    void OnRep_Coins();

    UFUNCTION(NetMulticast, Unreliable)
    void MulticastPlayTakeSound();

    void RefreshCoinMesh();
};
```

> **주의:** 이 코드는 Unreal에서 컴파일하지 않았습니다.

```cpp
// CoinChest.cpp
#include "CoinChest.h"

#include "Components/StaticMeshComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "Sound/SoundBase.h"

ACoinChest::ACoinChest()
{
    bReplicates = true;
    CoinMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CoinMesh"));
    RootComponent = CoinMesh;
}

void ACoinChest::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(ACoinChest, Coins);
}

bool ACoinChest::TakeCoins(int32 Count)
{
    if (GetLocalRole() != ROLE_Authority || Count <= 0 || Count > Coins)
    {
        return false;
    }

    Coins -= Count;
    RefreshCoinMesh();
    MulticastPlayTakeSound();
    return true;
}

void ACoinChest::OnRep_Coins()
{
    RefreshCoinMesh();
}

void ACoinChest::RefreshCoinMesh()
{
    CoinMesh->SetVisibility(Coins > 0);
}

void ACoinChest::MulticastPlayTakeSound_Implementation()
{
    UGameplayStatics::PlaySoundAtLocation(this, TakeSound, GetActorLocation());
}
```

남은 금화는 복제 속성이고 소리만 NetMulticast입니다. 서버에서 호출한 NetMulticast는 서버에서도 실행됩니다. 클라이언트 중에서는 호출한 순간 접속해 있고 [그 액터가 관련 있다고 판정된 클라이언트](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8#types-of-rpc)만 받을 수 있고, 나중에 접속한 플레이어에게는 지난 소리가 재생되지 않습니다. 그래서 상태를 알리는 용도로는 맞지 않습니다. Epic도 [RepNotify로 할 수 있는 일이면 RPC 대신 RepNotify를 쓰라고 권합니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-overview-for-unreal-engine?application_version=5.8#networking-tips).

C++에서 `OnRep_` 함수는 [클라이언트가 값을 받았을 때 호출됩니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicate-actor-properties-in-unreal-engine?application_version=5.8). 서버는 이 알림을 받지 않으므로 `TakeCoins`에서 `RefreshCoinMesh`를 [직접 부릅니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start-for-unreal-engine?application_version=5.8#3-making-the-player-respond-to-damage).

### 캐릭터: 요청과 판정

> **주의:** 이 코드는 Unreal에서 컴파일하지 않았습니다.

```cpp
// ExplorerCharacter.h
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "ExplorerCharacter.generated.h"

class ACoinChest;

UCLASS()
class AExplorerCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    // 플레이어 입력 처리에서 호출합니다.
    void RequestTakeCoins(ACoinChest* Chest, int32 Count);

private:
    UFUNCTION(Server, Reliable, WithValidation)
    void ServerTakeCoins(ACoinChest* Chest, int32 Count);

    UFUNCTION(Client, Reliable)
    void ClientTakeCoinsFailed();

    static constexpr int32 MaxTakeCount = 10;
    static constexpr double ClientInterval = 0.25;
    static constexpr double ServerInterval = 0.15;
    static constexpr double TakeRange = 200.0;

    UPROPERTY(Replicated)
    int32 Coins = 0;

    double LastRequestTime = -1.0;
    double LastTakeTime = -1.0;
};
```

> **주의:** 이 코드는 Unreal에서 컴파일하지 않았습니다.

```cpp
// ExplorerCharacter.cpp
#include "ExplorerCharacter.h"

#include "CoinChest.h"
#include "Engine/World.h"
#include "Net/UnrealNetwork.h"

void AExplorerCharacter::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME_CONDITION(AExplorerCharacter, Coins, COND_OwnerOnly);
}

void AExplorerCharacter::RequestTakeCoins(ACoinChest* Chest, int32 Count)
{
    const double Now = GetWorld()->GetTimeSeconds();
    if (Now - LastRequestTime < ClientInterval)
    {
        return;
    }

    LastRequestTime = Now;
    ServerTakeCoins(Chest, FMath::Clamp(Count, 1, MaxTakeCount));
}

bool AExplorerCharacter::ServerTakeCoins_Validate(ACoinChest* Chest, int32 Count)
{
    return Count >= 1 && Count <= MaxTakeCount;
}

void AExplorerCharacter::ServerTakeCoins_Implementation(ACoinChest* Chest, int32 Count)
{
    const double Now = GetWorld()->GetTimeSeconds();
    if (Now - LastTakeTime < ServerInterval)
    {
        return;
    }
    LastTakeTime = Now;

    const bool bInRange = IsValid(Chest)
        && FVector::DistSquared(GetActorLocation(), Chest->GetActorLocation()) <= FMath::Square(TakeRange);
    if (!bInRange || !Chest->TakeCoins(Count))
    {
        ClientTakeCoinsFailed();
        return;
    }

    Coins += Count;
}

void AExplorerCharacter::ClientTakeCoinsFailed_Implementation()
{
    UE_LOG(LogTemp, Log, TEXT("금화를 꺼내지 못했습니다."));
}
```

클라이언트는 거리나 성공 여부를 보내지 않습니다. 서버가 자기 월드의 위치로 거리를 계산하고 남은 금화를 확인합니다. 캐릭터가 가진 금화는 본인만 알면 되므로 [`COND_OwnerOnly`](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicate-actor-properties-in-unreal-engine?application_version=5.8#replication-condition-reference)로 소유자에게만 보냅니다.

## 5. 연결을 끊을 요청과 거절할 요청 구분하기

`WithValidation`을 붙이면 서버는 `_Implementation`보다 `_Validate`를 먼저 부릅니다. `_Validate`가 `false`를 돌려주면 해당 RPC만 취소되는 것이 아니라 [호출한 클라이언트의 연결이 끊깁니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8#server-rpc-validation).

그래서 이 글에서는 다음 기준으로 나눕니다. 문서에 정해진 규칙이 아니라 설계 선택입니다.

- `_Validate`: 정상 클라이언트라면 보낼 수 없는 값. 예: 음수 개수, 최대치를 넘는 개수
- `_Implementation`: 지연 때문에 정상 플레이에서도 생길 수 있는 실패. 예: 방금 다른 사람이 금화를 가져감, 조금 멀어짐, 상자가 사라짐

판정 순서만 표준 C++로 옮기면 엔진 없이 확인할 수 있습니다. 아래 코드는 g++ 13.3.0에서 `-std=c++17 -Wall -Wextra -Wpedantic`으로 컴파일해 실행했습니다. Unreal의 네트워크 동작을 시험한 것은 아닙니다.

```cpp
#include <iostream>
#include <string>
#include <vector>

struct Request {
    std::string label;
    double time;      // 서버가 요청을 받은 시각(초)
    double distance;  // 서버가 계산한 상자까지의 거리(cm)
    int count;        // 클라이언트가 보낸 값
};

class ChestServer {
public:
    std::string handle(const Request& request) {
        if (request.count < 1 || request.count > kMaxTakeCount) return "연결 종료";
        if (request.time - lastTakeTime_ < kServerInterval) return "무시";
        lastTakeTime_ = request.time;
        if (request.distance > kTakeRange || request.count > coins_) return "거절";
        coins_ -= request.count;
        return "승인";
    }

    int coins() const { return coins_; }

private:
    static constexpr int kMaxTakeCount = 10;
    static constexpr double kServerInterval = 0.15;
    static constexpr double kTakeRange = 200.0;

    int coins_ = 15;
    double lastTakeTime_ = -1.0;
};

int main() {
    const std::vector<Request> requests = {
        {"정상 요청", 0.00, 120.0, 10},
        {"0.05초 만에 다시 요청", 0.05, 120.0, 5},
        {"너무 먼 거리", 0.50, 900.0, 5},
        {"남은 금화보다 많음", 1.00, 120.0, 10},
        {"남은 만큼 요청", 1.50, 120.0, 5},
        {"음수 개수", 2.00, 120.0, -100},
    };

    ChestServer server;
    for (const Request& request : requests) {
        const std::string verdict = server.handle(request);
        std::cout << request.label << " -> " << verdict << ", 남은 금화 " << server.coins() << '\n';
    }
}
```

```text
정상 요청 -> 승인, 남은 금화 5
0.05초 만에 다시 요청 -> 무시, 남은 금화 5
너무 먼 거리 -> 거절, 남은 금화 5
남은 금화보다 많음 -> 거절, 남은 금화 5
남은 만큼 요청 -> 승인, 남은 금화 0
음수 개수 -> 연결 종료, 남은 금화 0
```

음수 개수를 막지 않으면 `coins_ -= -100`이 되어 상자의 금화가 오히려 늘어납니다. 클라이언트에서 `Clamp`를 했더라도 서버에서 다시 확인해야 하는 이유입니다.

## 6. Reliable을 아껴 쓰는 기준

RPC는 [기본이 Unreliable](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8#reliability)입니다. `Reliable`은 상대가 받았다고 확인할 때까지 다시 보내고, 그동안 뒤따르는 Reliable RPC의 실행도 미룹니다. 대역폭도 더 쓰므로 꼭 필요한 호출에만 붙입니다.

| RPC | 선택 | 이유 |
| --- | --- | --- |
| `ServerTakeCoins` | Reliable | 사라지면 입력이 무시된 것처럼 보이고, 호출 빈도가 낮음 |
| `ClientTakeCoinsFailed` | Reliable | 드물게 발생하고 결과를 알려야 함 |
| `MulticastPlayTakeSound` | Unreliable | 한 번 놓쳐도 게임 상태가 틀어지지 않음 |
| Tick마다 보내는 값 | Unreliable | 다음 값이 곧 도착함 |

Reliable RPC를 버튼 입력에 그대로 연결하면 연타로 대기열이 넘칠 수 있습니다. 빠른 시작 문서는 [대기열이 넘치면 사용자의 연결이 강제로 끊긴다](https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start-for-unreal-engine?application_version=5.8#6-shooting-the-projectile)고 설명합니다. 예제의 `ClientInterval`은 이 문제를 줄입니다. 클라이언트 코드는 조작될 수 있으므로 `ServerInterval`도 따로 둡니다. 서버 간격이 더 짧은 것은 요청의 도착 간격이 지연 변동으로 좁아질 수 있기 때문입니다. `ServerInterval` 안에 다시 온 요청을 알림 없이 버리는 것은 과도한 호출에 응답까지 보내지 않으려는 의도적인 선택이며, 그 대신 재전송으로 몰려서 도착한 정상 요청도 버려질 수 있습니다. 두 값은 예시이므로 기능에 맞게 정합니다.

[UFUNCTION 지정자 문서](https://dev.epicgames.com/documentation/en-us/unreal-engine/ufunctions-in-unreal-engine?application_version=5.8)는 `Reliable`과 `Unreliable`을 `Client`나 `Server`와 함께 쓴다고 적었지만, [실행 순서 문서](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicated-object-execution-order-in-unreal-engine?application_version=5.8#multicast-versus-unicast-ordering)는 Reliable과 Unreliable 멀티캐스트를 모두 설명합니다. 이 글은 뒤의 문서를 따랐습니다.

## 7. 자주 하는 실수

- **RPC와 속성이 함께 도착한다고 가정합니다.** 보통 [RPC가 먼저 실행되고 속성이 나중에 갱신됩니다](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicated-object-execution-order-in-unreal-engine?application_version=5.8#order-between-rp-cs-and-actor-properties). Unreliable NetMulticast는 예외로, 보통 속성이 갱신된 뒤에 실행됩니다. Client RPC 안에서 방금 서버가 바꾼 `Coins`를 읽으면 이전 값일 수 있습니다. 필요한 값은 RPC 인자로 넘기거나 `OnRep_`에서 처리합니다.
- **여러 액터의 RPC 순서를 믿습니다.** 순서는 [같은 액터의 Reliable RPC끼리](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicated-object-execution-order-in-unreal-engine?application_version=5.8#order-inside-an-actor) 보장되고, 서로 다른 액터 사이에서는 보장되지 않습니다.
- **지연이 없는 환경에서만 확인합니다.** 에디터의 [네트워크 에뮬레이션](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-network-emulation-in-unreal-engine?application_version=5.8#recommendations-for-use)으로 지연과 손실을 넣을 수 있습니다. 문서는 왕복 핑 500, 패킷 손실 10% 이상 같은 가혹한 조건을 예로 듭니다.

### UE4와 다른 점

[4.27 문서](https://dev.epicgames.com/documentation/en-us/unreal-engine/rpcs?application_version=4.27#validation)는 클라이언트에서 서버로 보내는 RPC에 `_Validate` 함수가 필요하다고 설명합니다. 다만 [4.27 빠른 시작 예제](https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start?application_version=4.27)는 `WithValidation` 없이 Server RPC를 선언하므로, 4.27에서 항상 필수라고 보기는 어렵습니다. 5.8 문서는 `WithValidation`을 붙일 수 있는 선택 사항으로 설명합니다. 붙이지 않더라도 `_Implementation`에서 서버 판정은 해야 합니다.

## 8. 체크리스트

- [ ] Server RPC를 호출하는 클라이언트가 그 액터를 소유하는지 확인합니다.
- [ ] 클라이언트가 결과가 아니라 요청만 보내는지 확인합니다.
- [ ] `_Validate`에는 정상 클라이언트가 보낼 수 없는 값만 넣습니다.
- [ ] 거리, 수량, 시간 간격을 서버에서 다시 판정합니다.
- [ ] 계속 유지되는 상태는 복제 속성으로, 짧은 연출은 Unreliable NetMulticast로 보냅니다.
- [ ] 입력에 연결한 Reliable RPC의 호출 빈도를 제한합니다.
- [ ] 지연과 패킷 손실을 넣고 확인합니다.
