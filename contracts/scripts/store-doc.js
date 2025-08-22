const hre = require("hardhat");

async function main() {
  const [signer] = await hre.ethers.getSigners();
  console.log("Using account:", signer.address);

  const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const DocRegistry = await hre.ethers.getContractFactory("DocRegistry");
  const contract = DocRegistry.attach(contractAddress);

  const docHash = "0x394e3b1d72f08912cdee89eebff658c52d603e5e56837a5c1d62a9573bffdcf1";
  // Using a placeholder receiver hash (you can modify this if needed)
  const receiverHash = "0x0000000000000000000000000000000000000000000000000000000000000000";

  console.log("Storing document hash:", docHash);
  const tx = await contract.storeDocument(receiverHash, docHash);
  await tx.wait();
  console.log("Transaction completed");

  const isValid = await contract.verifyDocument(docHash);
  console.log("Document verification result:", isValid);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
