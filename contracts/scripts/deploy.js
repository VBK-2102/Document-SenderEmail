const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  const DocRegistry = await hre.ethers.getContractFactory("DocRegistry", deployer);
  const contract = await DocRegistry.deploy();
  await contract.waitForDeployment();
  const addr = await contract.getAddress();
  console.log("DocRegistry deployed to:", addr);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
